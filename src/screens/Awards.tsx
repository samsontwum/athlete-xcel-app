import { useEffect, useMemo, useState } from "react";
import { Linking, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Busy, Button, Card, ErrorText, Muted, Page, Section, Strong, Title } from "../ui";
import { supabase, SITE_URL } from "../supabase";
import { summary, type SessionRow } from "../sessions";
import { sessionCounts } from "../shared/dataTrust";
import { vestRhythm, WEEKLY, type Rhythm } from "../shared/vestRhythm";
import { ageGroupOf } from "../improve";
import { calculateAwards, calculateStreak, isNewMedal, medalCount, MEDAL_NAMES, MEDALS, type Award, type Medal } from "../shared/awards";
import { formatDate, locale, t } from "../i18n";

/*
 * Awards: the streak, the medals (bronze, silver, gold) and the personal
 * records. Worked out like the website (lib/awards.ts): only sessions
 * that count earn medals; nothing is stored.
 */
const MEDAL_COLORS: Record<Medal, { face: string; rim: string }> = {
  bronze: { face: "#d08b4f", rim: "#8a4f22" },
  silver: { face: "#cfd5dc", rim: "#6f7b87" },
  gold: { face: "#f4c63d", rim: "#9a7200" },
};

export default function Awards({ userId, rows, error, isPlayer }: { userId: string; rows: SessionRow[] | null; error: string; isPlayer: boolean }) {
  const { c } = useTheme();
  const [rhythm, setRhythm] = useState<Rhythm | null>(null);
  const [birth, setBirth] = useState<string | null>(null);

  useEffect(() => {
    if (!isPlayer) return;
    Promise.all([supabase.rpc("my_club_rhythm"), supabase.from("profiles").select("date_of_birth").eq("id", userId).maybeSingle()]).then(([club, profile]) => {
      const row = !club.error && Array.isArray(club.data) ? club.data[0] : null;
      setRhythm(row ? vestRhythm({ vestCount: row.vest_count, trainingsPerWeek: row.trainings_per_week, squadSize: row.squad_size }) : WEEKLY);
      setBirth((profile.data?.date_of_birth as string | null | undefined) ?? null);
    });
  }, [userId, isPlayer]);

  const today = useMemo(() => new Date(), []);
  const counted = useMemo(() => (rows ?? []).filter(sessionCounts), [rows]);
  const awards = useMemo(() => (rhythm ? calculateAwards(counted, ageGroupOf(birth), today, rhythm) : null), [counted, birth, today, rhythm]);
  // The streak counts every session with the vest, as on the website's home page.
  const streak = useMemo(() => calculateStreak(rows ?? [], today, rhythm?.weeks ?? 1), [rows, today, rhythm]);
  // Personal records: every session from the vest, also your own trainings.
  const records = useMemo(() => summary(rows ?? []), [rows]);

  if (!isPlayer)
    return (
      <Page>
        <Title>{t("Awards")}</Title>
        <Muted>{t("Awards are for player accounts.")}</Muted>
      </Page>
    );

  const medals = awards ? medalCount(awards) : null;
  const turn = streak.periodWeeks > 1;
  const one = (value: number, digits: number) => value.toFixed(digits).replace(".", locale === "en-GB" ? "." : ",");

  return (
    <Page>
      <Title>{t("Awards")}</Title>
      {!!error && <ErrorText>{error}</ErrorText>}
      {(rows === null || !awards) && !error && <Busy text={t("Loading…")} />}

      {rows && awards && medals && (
        <>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <Text style={{ fontSize: 30, fontWeight: "900", color: c.green }}>{streak.current}</Text>
              <Strong>
                {turn ? (streak.current === 1 ? t("turn in a row") : t("turns in a row")) : streak.current === 1 ? t("week in a row") : t("weeks in a row")}
              </Strong>
            </View>
            <Muted>
              {turn
                ? streak.activeThisWeek
                  ? t("This turn is done ✓")
                  : t("One session in these {weeks} weeks keeps it going", { weeks: streak.periodWeeks })
                : streak.activeThisWeek
                  ? t("This week is done ✓")
                  : streak.current > 0
                    ? t("Add a session this week to keep it going")
                    : t("Start a streak this week")}
            </Muted>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
              {streak.weeks.map((week, index) => (
                <View
                  key={week.week}
                  style={{
                    flex: 1,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: week.active ? c.green : index === streak.weeks.length - 1 ? "transparent" : c.line,
                    borderWidth: !week.active && index === streak.weeks.length - 1 ? 1.5 : 0,
                    borderStyle: "dashed",
                    borderColor: c.green,
                  }}
                />
              ))}
            </View>
          </Card>

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 8 }}>
            <Section>{t("Medals")}</Section>
            <Text style={{ fontSize: 13, color: c.muted }}>
              <Text style={{ fontWeight: "900", color: c.green }}>{medals.earned}</Text> {t("of {total} medals", { total: medals.total })}
            </Text>
          </View>
          <Muted>{t("Bronze, silver and gold for measured performances. Only checked GPS files and club data count.")}</Muted>
          {awards.map((award) => (
            <AwardRow key={award.id} award={award} fresh={isNewMedal(award, today)} />
          ))}

          <Section>{t("Personal records")}</Section>
          <Card>
            {[
              { label: t("Top speed"), best: records.topSpeed, unit: "km/h", digits: 1 },
              { label: t("Longest distance"), best: records.longest, unit: "km", digits: 2 },
              { label: t("Most sprint distance"), best: records.mostSprint, unit: "km", digits: 2 },
              { label: t("Most accelerations"), best: records.mostAccelerations, unit: "", digits: 0 },
            ].map((item, index) => (
              <View key={item.label} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ flexShrink: 1 }}>
                  <Strong>{item.label}</Strong>
                  <Muted>{item.best ? formatDate(item.best.date) : t("No sessions yet")}</Muted>
                </View>
                <Text style={{ fontSize: 20, fontWeight: "900", color: c.green }}>
                  {item.best ? one(item.best.value, item.digits) : "–"}
                  {item.best && item.unit ? <Text style={{ fontSize: 12, color: c.muted }}> {item.unit}</Text> : null}
                </Text>
              </View>
            ))}
          </Card>
          <Muted>{t("Only data from the GPS vest counts.")}</Muted>
          <Button label={t("All achievements on the platform")} onPress={() => Linking.openURL(`${SITE_URL}/player/achievements`)} secondary />
        </>
      )}
    </Page>
  );
}

function AwardRow({ award, fresh }: { award: Award; fresh: boolean }) {
  const { c } = useTheme();
  const current = award.tier > 0 ? MEDALS[award.tier - 1] : null;
  return (
    <Card style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <MedalIcon medal={current} color={c.muted} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontWeight: "900", color: c.ink }}>
            {t(award.title)}
          </Text>
          {fresh && (
            <View style={{ backgroundColor: "#c6f432", borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Text style={{ fontSize: 10, fontWeight: "900", color: "#0d0d0c" }}>{t("NEW")}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: "row", gap: 4 }}>
            {MEDALS.map((medal, index) => (
              <View
                key={medal}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  borderWidth: 1,
                  backgroundColor: index < award.tier ? MEDAL_COLORS[medal].face : "transparent",
                  borderColor: index < award.tier ? MEDAL_COLORS[medal].rim : c.line,
                }}
              />
            ))}
          </View>
        </View>
        {award.complete ? (
          <Muted>
            {t("All three medals")}
            {award.earnedOn ? ` · ${formatDate(award.earnedOn, { day: "numeric", month: "short" })}` : ""}
          </Muted>
        ) : (
          <>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden", marginTop: 2 }}>
              <View style={{ width: `${Math.round(award.progress * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: award.next ? MEDAL_COLORS[award.next].rim : c.green }} />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 12, color: c.muted }}>
                {award.next ? `${t(MEDAL_NAMES[award.next])}: ` : ""}
                {t(award.how)}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "900", color: c.green }}>{t(award.left)}</Text>
            </View>
          </>
        )}
      </View>
    </Card>
  );
}

/* A medal on a ribbon; an empty outline when nothing is earned yet (components/MedalIcon). */
function MedalIcon({ medal, color, size = 40 }: { medal: Medal | null; color: string; size?: number }) {
  const m = medal ? MEDAL_COLORS[medal] : null;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Path d="M13 3h6l3 11h-6z" fill={m ? "#0b7a44" : "none"} stroke={m ? "none" : color} strokeOpacity={0.4} />
      <Path d="M27 3h-6l-3 11h6z" fill={m ? "#14a05c" : "none"} stroke={m ? "none" : color} strokeOpacity={0.4} />
      <Circle cx={20} cy={25} r={11} fill={m ? m.face : "none"} stroke={m ? m.rim : color} strokeOpacity={m ? 1 : 0.45} strokeWidth={2.5} strokeDasharray={m ? undefined : "3 3"} />
      {m && <Path d="M20 19.5l1.7 3.4 3.8.5-2.8 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.8-2.6 3.8-.5z" fill={m.rim} />}
    </Svg>
  );
}
