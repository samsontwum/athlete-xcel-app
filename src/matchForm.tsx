import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { supabase } from "./supabase";
import { useTheme } from "./theme";
import { Input, Label, Muted } from "./ui";
import { t } from "./i18n";
import { clubPlace, parseClubs, type FootballClub } from "./shared/footballClubs";
import { MAX_NOTE, PLAYED_POSITIONS, POSITION_LABELS, type MatchDetails } from "./shared/matchDetails";

/*
 * The optional questions before a match is uploaded, as on the website:
 * the opponent (Belgian club list), the result, home or away, the position
 * played, and for the player himself his own mark out of 10 and a note.
 */

export type MatchAnswers = { opponent: FootballClub | null; details: MatchDetails };

export function Pill({ on, label, onPress, round }: { on: boolean; label: string; onPress: () => void; round?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityState={{ selected: on }}
      style={{
        borderWidth: 1,
        borderColor: on ? c.green : round ? c.line : c.green,
        backgroundColor: on ? c.green : "transparent",
        borderRadius: 999,
        ...(round ? { width: 40, height: 40, alignItems: "center", justifyContent: "center" } : { paddingVertical: 7, paddingHorizontal: 12 }),
      }}
    >
      <Text style={{ color: on ? c.onGreen : round ? c.ink : c.green, fontWeight: "800", fontSize: round ? 15 : 13 }}>{label}</Text>
    </Pressable>
  );
}

function Score({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }) {
  const { c } = useTheme();
  const step = (delta: number) => onChange(Math.max(0, Math.min(40, (value ?? 0) + delta)));
  const button = (text: string, delta: number) => (
    <Pressable
      onPress={() => step(delta)}
      hitSlop={6}
      style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: c.green, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ color: c.green, fontSize: 18, fontWeight: "900" }}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
      <Text style={{ fontSize: 12, color: c.muted, fontWeight: "700" }} numberOfLines={1}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {button("−", -1)}
        <Text style={{ fontSize: 28, fontWeight: "900", color: value === null ? c.muted : c.ink, minWidth: 30, textAlign: "center" }}>{value ?? "–"}</Text>
        {button("+", 1)}
      </View>
    </View>
  );
}

/** Search the Belgian club list; a missing club can be added (an admin checks it). */
export function ClubSearch({ value, onChange }: { value: FootballClub | null; onChange: (club: FootballClub | null) => void }) {
  const { c } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FootballClub[]>([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const { data } = await supabase.rpc("search_football_clubs", { q: term, max_rows: 8 });
      if (active) {
        setResults(parseClubs(data));
        setSearching(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  async function add() {
    setError("");
    const { data, error: addError } = await supabase.rpc("suggest_football_club", {
      club_name: query.trim(),
      club_municipality: place.trim(),
      club_locality: null,
    });
    if (addError || typeof data !== "string") {
      setError(addError?.message ?? t("The club could not be added. Try again."));
      return;
    }
    onChange({ id: data, name: query.trim(), municipality: place.trim(), locality: null, stamnummer: null, status: "pending", onPlatform: false });
    setAdding(false);
    setQuery("");
    setPlace("");
  }

  if (value) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: c.green, borderRadius: 12, padding: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }} numberOfLines={1}>
            {value.name}
          </Text>
          {!!clubPlace(value) && <Text style={{ fontSize: 12, color: c.muted }}>{clubPlace(value)}</Text>}
        </View>
        <Pressable onPress={() => onChange(null)} hitSlop={8}>
          <Text style={{ color: c.green, fontWeight: "800" }}>{t("Change")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <Input value={query} onChangeText={setQuery} placeholder={t("Club name, municipality or village")} autoCorrect={false} />
      {searching && <Muted>{t("Searching…")}</Muted>}
      {results.map((club) => (
        <Pressable
          key={club.id}
          onPress={() => {
            onChange(club);
            setQuery("");
          }}
          style={({ pressed }) => ({ paddingVertical: 9, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: c.line, opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>{club.name}</Text>
          {!!clubPlace(club) && <Text style={{ fontSize: 12, color: c.muted }}>{clubPlace(club)}</Text>}
        </Pressable>
      ))}
      {query.trim().length >= 2 && !searching && !adding && (
        <Pressable onPress={() => setAdding(true)} hitSlop={6}>
          <Text style={{ color: c.green, fontWeight: "800", fontSize: 13 }}>{t("Club not in the list? Add it")}</Text>
        </Pressable>
      )}
      {adding && (
        <View style={{ gap: 8 }}>
          <Input value={place} onChangeText={setPlace} placeholder={t("Municipality")} />
          <Pressable onPress={add} disabled={place.trim().length < 2} style={{ opacity: place.trim().length < 2 ? 0.5 : 1 }}>
            <Text style={{ color: c.green, fontWeight: "800" }}>{t("Add {name}", { name: query.trim() })}</Text>
          </Pressable>
          {!!error && <Text style={{ color: c.error, fontSize: 13 }}>{error}</Text>}
        </View>
      )}
    </View>
  );
}

export function MatchQuestions({
  value,
  onChange,
  ownMatch,
  askPosition = true,
  askOpponent = true,
}: {
  value: MatchAnswers;
  onChange: (value: MatchAnswers) => void;
  /** The player uploads his own match: only then his mark and note are asked. */
  ownMatch: boolean;
  /** One player's match. Not when a trainer uploads the whole squad at once. */
  askPosition?: boolean;
  askOpponent?: boolean;
}) {
  const { c } = useTheme();
  const { details } = value;
  const set = (part: Partial<MatchDetails>) => onChange({ ...value, details: { ...details, ...part } });
  // Both scores start together, so "0 – 0" is a real answer and an empty result stays empty.
  const setScore = (key: "teamScore" | "opponentScore", score: number | null) =>
    set({
      teamScore: details.teamScore ?? 0,
      opponentScore: details.opponentScore ?? 0,
      [key]: score,
    });

  return (
    <View style={{ gap: 10 }}>
      {askOpponent && (
        <>
          <Label>{t("Opponent")}</Label>
          <ClubSearch value={value.opponent} onChange={(opponent) => onChange({ ...value, opponent })} />
        </>
      )}

      <Label>{t("Result")}</Label>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
        <Score label={t("Your team")} value={details.teamScore} onChange={(score) => setScore("teamScore", score)} />
        <Text style={{ fontSize: 22, fontWeight: "900", color: c.muted, paddingBottom: 4 }}>–</Text>
        <Score label={t("Opponent")} value={details.opponentScore} onChange={(score) => setScore("opponentScore", score)} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Pill on={details.venue === "home"} label={t("At home")} onPress={() => set({ venue: details.venue === "home" ? null : "home" })} />
        <Pill on={details.venue === "away"} label={t("Away")} onPress={() => set({ venue: details.venue === "away" ? null : "away" })} />
        {details.teamScore !== null && (
          <Pressable onPress={() => set({ teamScore: null, opponentScore: null })} hitSlop={8} style={{ marginLeft: "auto" }}>
            <Text style={{ color: c.muted, fontWeight: "700", fontSize: 13 }}>{t("Clear result")}</Text>
          </Pressable>
        )}
      </View>

      {askPosition && (
        <>
          <Label>{t("Position played")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {PLAYED_POSITIONS.map((position) => (
              <Pill
                key={position}
                on={details.position === position}
                label={t(POSITION_LABELS[position])}
                onPress={() => set({ position: details.position === position ? null : position })}
              />
            ))}
          </View>
        </>
      )}

      {ownMatch && (
        <>
          <Label>{t("Your mark out of 10")}</Label>
          <Muted>{t("Only you see your mark and note. It never counts for scouts or scores.")}</Muted>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((mark) => (
              <Pill key={mark} round on={details.rating === mark} label={String(mark)} onPress={() => set({ rating: details.rating === mark ? null : mark })} />
            ))}
          </View>
          <Input
            value={details.note ?? ""}
            onChangeText={(note) => set({ note: note || null })}
            placeholder={t("A short note for yourself, e.g. what went well")}
            maxLength={MAX_NOTE}
            multiline
            style={{ minHeight: 70, textAlignVertical: "top" }}
          />
        </>
      )}
    </View>
  );
}
