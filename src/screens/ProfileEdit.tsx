import { useEffect, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, ErrorText, Input, Label, Muted, Page, Strong, Title } from "../ui";
import { loadProfile, parseBirthDate, removePhoto, saveProfile, showBirthDate, uploadPhoto, type PlayerProfile } from "../profileEdit";
import {
  AMBITION_LIMIT,
  BIO_LIMIT,
  languagesFromText,
  MAX_CAREER,
  MAX_STRENGTHS,
  measure,
  parseCareer,
  parseLanguages,
  parseStrengths,
  STRENGTH_NAMES,
  STRENGTHS,
  type Strength,
} from "../shared/playerBio";
import { FORMATION_NAMES, FORMATIONS, isFormation, spotOf, type FormationName } from "../shared/formations";
import { LEVELS, type TeamLevel } from "../shared/levels";
import { t } from "../i18n";

/*
 * Edit the player passport, the same one as on the website: photo,
 * personal details, football details, favourite system, strengths,
 * bio, ambition and earlier clubs. Everything is optional.
 */
type CareerDraft = { club: string; from: string; to: string; level: TeamLevel | "" };
type Photo = { uri: string; mimeType: string | null };

const FEET = ["Left", "Right", "Both"] as const;
const MAX_PHOTO = 5 * 1024 * 1024;

export default function ProfileEdit({ userId, onBack, onSaved }: { userId: string; onBack: () => void; onSaved: (name: string) => void }) {
  const { c } = useTheme();
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [birth, setBirth] = useState("");
  const [nationality, setNationality] = useState("");
  const [placeOfBirth, setPlaceOfBirth] = useState("");
  const [languages, setLanguages] = useState("");
  const [position, setPosition] = useState("");
  const [secondary, setSecondary] = useState("");
  const [foot, setFoot] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [system, setSystem] = useState<FormationName>("4-3-3");
  const [spotKey, setSpotKey] = useState("");
  const [strengths, setStrengths] = useState<Strength[]>([]);
  const [bio, setBio] = useState("");
  const [ambition, setAmbition] = useState("");
  const [career, setCareer] = useState<CareerDraft[]>([]);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [dropPhoto, setDropPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadProfile(userId)
      .then((loaded) => {
        if (!mounted) return;
        if (!loaded) return setError(t("Your player profile could not be found."));
        setProfile(loaded);
        setFullName(loaded.full_name ?? "");
        setBirth(showBirthDate(loaded.date_of_birth));
        setNationality(loaded.nationality ?? "");
        setPlaceOfBirth(loaded.place_of_birth ?? "");
        setLanguages(parseLanguages(loaded.languages).join(", "));
        setPosition(loaded.position ?? "");
        setSecondary(loaded.secondary_position ?? "");
        setFoot(loaded.preferred_foot ?? "");
        setHeight(loaded.height_cm ? String(loaded.height_cm) : "");
        setWeight(loaded.weight_kg ? String(loaded.weight_kg) : "");
        if (isFormation(loaded.preferred_system)) setSystem(loaded.preferred_system);
        setSpotKey(spotOf(loaded.preferred_system, loaded.preferred_spot) ? (loaded.preferred_spot as string) : "");
        setStrengths(parseStrengths(loaded.strengths));
        setBio(loaded.bio ?? "");
        setAmbition(loaded.ambition ?? "");
        setCareer(
          parseCareer(loaded.career).map((row) => ({
            club: row.club,
            from: row.from ? String(row.from) : "",
            to: row.to ? String(row.to) : "",
            level: row.level ?? "",
          }))
        );
      })
      .catch(() => mounted && setError(t("We couldn't load your profile.")))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [userId]);

  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setSaved(false);
    };
  }

  async function pickPhoto() {
    setError("");
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if (asset.mimeType && !asset.mimeType.startsWith("image/")) return setError(t("Please choose an image file."));
    if (asset.fileSize && asset.fileSize > MAX_PHOTO) return setError(t("Profile photos must be smaller than 5 MB."));
    setPhoto({ uri: asset.uri, mimeType: asset.mimeType ?? null });
    setDropPhoto(false);
    setSaved(false);
  }

  function toggleStrength(strength: Strength) {
    setSaved(false);
    setStrengths((current) =>
      current.includes(strength) ? current.filter((item) => item !== strength) : current.length < MAX_STRENGTHS ? [...current, strength] : current
    );
  }

  function updateCareer(index: number, patch: Partial<CareerDraft>) {
    setSaved(false);
    setCareer((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function save() {
    if (saving) return;
    setError("");
    setSaved(false);
    const heightCm = height.trim() ? measure(height, 120, 220) : null;
    const weightKg = weight.trim() ? measure(weight, 25, 130) : null;
    if (height.trim() && heightCm === null) return setError(t("Enter your height in centimetres, between 120 and 220."));
    if (weight.trim() && weightKg === null) return setError(t("Enter your weight in kilograms, between 25 and 130."));
    const dateOfBirth = parseBirthDate(birth);
    if (dateOfBirth === "invalid") return setError(t("Enter your date of birth as day/month/year."));

    setSaving(true);
    try {
      let photoUrl = profile?.profile_photo_url ?? null;
      if (dropPhoto || photo) {
        await removePhoto(profile?.profile_photo_url ?? null).catch(() => undefined);
        photoUrl = null;
      }
      if (photo) photoUrl = await uploadPhoto(userId, photo.uri, photo.mimeType);

      const careerRows = parseCareer(
        career.map((row) => ({ club: row.club, from: row.from ? Number(row.from) : null, to: row.to ? Number(row.to) : null, level: row.level || null }))
      );
      const languageList = languagesFromText(languages);
      const spot = spotOf(system, spotKey);
      const update = {
        full_name: fullName.trim() || null,
        date_of_birth: dateOfBirth,
        nationality: nationality.trim() || null,
        place_of_birth: placeOfBirth.trim().slice(0, 80) || null,
        languages: languageList.length ? languageList : null,
        // No position typed: the place in his favourite system says it.
        position: position.trim() || (spot ? spot.label : null),
        secondary_position: secondary.trim() || null,
        preferred_foot: foot || null,
        height_cm: heightCm,
        weight_kg: weightKg,
        bio: bio.trim().slice(0, BIO_LIMIT) || null,
        strengths: strengths.length ? strengths : null,
        ambition: ambition.trim().slice(0, AMBITION_LIMIT) || null,
        career: careerRows.length ? careerRows : null,
        preferred_system: spot ? system : null,
        preferred_spot: spot ? spot.key : null,
        profile_photo_url: photoUrl,
      };
      await saveProfile(userId, update);
      setProfile((current) => (current ? { ...current, ...update } : current));
      setPhoto(null);
      setDropPhoto(false);
      setSaved(true);
      onSaved(update.full_name ?? "");
    } catch {
      setError(t("We couldn't save your profile."));
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <Page>
        <Back onPress={onBack} />
        <Busy text={t("Loading…")} />
      </Page>
    );

  const shownPhoto = photo?.uri ?? (dropPhoto ? null : profile?.profile_photo_url ?? null);
  const spot = spotOf(system, spotKey);

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{t("Edit your passport")}</Title>
      <Muted>{t("Everything is optional. A complete passport helps clubs and scouts get to know you, not just your numbers.")}</Muted>

      <Card>
        <Label>{t("Photo")}</Label>
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, overflow: "hidden", backgroundColor: c.line, alignItems: "center", justifyContent: "center" }}>
            {shownPhoto ? (
              <Image source={{ uri: shownPhoto }} style={{ width: 84, height: 84 }} />
            ) : (
              <Text style={{ fontSize: 28, fontWeight: "900", color: c.muted }}>{(fullName.trim()[0] ?? "?").toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Muted>{t("A clear photo of your face, in sports kit. JPG, PNG or WebP up to 5 MB.")}</Muted>
          </View>
        </View>
        <Button label={t("Choose photo")} onPress={pickPhoto} secondary />
        {!!shownPhoto && (
          <Button
            label={t("Remove photo")}
            onPress={() => {
              setPhoto(null);
              setDropPhoto(true);
              setSaved(false);
            }}
            secondary
          />
        )}
      </Card>

      <Card>
        <Label>{t("Personal")}</Label>
        <Field label={t("Full name")}>
          <Input value={fullName} onChangeText={changed(setFullName)} autoComplete="name" />
        </Field>
        <Field label={t("Date of birth")}>
          <Input value={birth} onChangeText={changed(setBirth)} placeholder={t("dd/mm/yyyy")} keyboardType="numbers-and-punctuation" />
        </Field>
        <Field label={t("Nationality")}>
          <Input value={nationality} onChangeText={changed(setNationality)} placeholder={t("e.g. Ghanaian")} />
        </Field>
        <Field label={t("Place of birth")}>
          <Input value={placeOfBirth} onChangeText={changed(setPlaceOfBirth)} placeholder={t("e.g. Koforidua")} maxLength={80} />
        </Field>
        <Field label={t("Languages")} hint={t("Separate with commas. Up to 6.")}>
          <Input value={languages} onChangeText={changed(setLanguages)} placeholder={t("e.g. English, Twi, French")} />
        </Field>
      </Card>

      <Card>
        <Label>{t("Football")}</Label>
        <Field label={t("Primary position")}>
          <Input value={position} onChangeText={changed(setPosition)} placeholder={t("e.g. Striker")} />
        </Field>
        <Field label={t("Secondary position")}>
          <Input value={secondary} onChangeText={changed(setSecondary)} placeholder={t("e.g. Winger")} />
        </Field>
        <Field label={t("Preferred foot")}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {FEET.map((option) => (
              <Chip key={option} label={t(option)} on={foot === option} onPress={() => changed(setFoot)(foot === option ? "" : option)} grow />
            ))}
          </View>
        </Field>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label={t("Height (cm)")}>
              <Input value={height} onChangeText={changed(setHeight)} keyboardType="number-pad" maxLength={3} />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("Weight (kg)")}>
              <Input value={weight} onChangeText={changed(setWeight)} keyboardType="number-pad" maxLength={3} />
            </Field>
          </View>
        </View>
      </Card>

      <Card>
        <Label>{t("Favourite system and your place in it")}</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {FORMATION_NAMES.map((name) => (
            <Chip
              key={name}
              label={name}
              on={system === name}
              grow
              onPress={() => {
                setSaved(false);
                setSystem(name);
                setSpotKey((key) => (spotOf(name, key) ? key : ""));
              }}
            />
          ))}
        </View>
        <Muted>{spot ? t("Your place: {place}", { place: t(spot.label) }) : t("Tap your place on the pitch.")}</Muted>
        <SpotPitch system={system} spotKey={spotKey} onPick={(key) => changed(setSpotKey)(key === spotKey ? "" : key)} />
      </Card>

      <Card>
        <Label>{t("Your strengths")}</Label>
        <Muted>{t("Pick up to 3. Scouts see these as your own choice, apart from the measured data.")}</Muted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
          {STRENGTHS.map((strength) => (
            <Chip
              key={strength}
              label={t(STRENGTH_NAMES[strength])}
              on={strengths.includes(strength)}
              disabled={!strengths.includes(strength) && strengths.length >= MAX_STRENGTHS}
              onPress={() => toggleStrength(strength)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <Label>{t("About you")}</Label>
        <Field label={t("Short bio")} hint={`${bio.length}/${BIO_LIMIT}`}>
          <Input
            value={bio}
            onChangeText={changed(setBio)}
            placeholder={t("Who are you as a player? How did you start, what do you love about the game?")}
            multiline
            maxLength={BIO_LIMIT}
            style={{ minHeight: 110, textAlignVertical: "top" }}
          />
        </Field>
        <Field label={t("Your ambition")} hint={`${ambition.length}/${AMBITION_LIMIT}`}>
          <Input
            value={ambition}
            onChangeText={changed(setAmbition)}
            placeholder={t("e.g. Play professionally in Europe and for the national team.")}
            multiline
            maxLength={AMBITION_LIMIT}
            style={{ minHeight: 70, textAlignVertical: "top" }}
          />
        </Field>
      </Card>

      <Card>
        <Label>{t("Earlier clubs")}</Label>
        <Muted>{t("Newest first. Leave the end year empty for a club you still play for.")}</Muted>
        {career.map((row, index) => (
          <View key={index} style={{ gap: 8, paddingTop: 10, marginTop: 4, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <Input value={row.club} onChangeText={(club) => updateCareer(index, { club })} placeholder={t("Club")} maxLength={60} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Input style={{ flex: 1 }} value={row.from} onChangeText={(from) => updateCareer(index, { from: from.replace(/\D/g, "") })} placeholder={t("From year")} keyboardType="number-pad" maxLength={4} />
              <Input style={{ flex: 1 }} value={row.to} onChangeText={(to) => updateCareer(index, { to: to.replace(/\D/g, "") })} placeholder={t("To year")} keyboardType="number-pad" maxLength={4} />
            </View>
            <Muted>{t("Level (optional)")}</Muted>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {LEVELS.map((level) => (
                <Chip key={level.code} label={t(level.label)} on={row.level === level.code} onPress={() => updateCareer(index, { level: row.level === level.code ? "" : level.code })} />
              ))}
            </ScrollView>
            <Pressable
              onPress={() => {
                setSaved(false);
                setCareer((rows) => rows.filter((_, i) => i !== index));
              }}
              style={{ paddingVertical: 4 }}
            >
              <Text style={{ color: c.error, fontWeight: "700" }}>{t("Remove club")}</Text>
            </Pressable>
          </View>
        ))}
        {career.length < MAX_CAREER && (
          <Button
            label={t("Add a club")}
            onPress={() => {
              setSaved(false);
              setCareer((rows) => [...rows, { club: "", from: "", to: "", level: "" }]);
            }}
            secondary
          />
        )}
      </Card>

      {!!error && <ErrorText>{error}</ErrorText>}
      {saved && <Strong color={c.green}>{t("Your player profile has been saved successfully.")}</Strong>}
      {saving ? <Busy text={t("Saving changes...")} /> : <Button label={t("Save changes")} onPress={save} />}
    </Page>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12, color: c.muted }}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

function Chip({ label, on, onPress, disabled, grow }: { label: string; on: boolean; onPress: () => void; disabled?: boolean; grow?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        { borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : "transparent", borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12, alignItems: "center" },
        grow && { flex: 1, paddingHorizontal: 4 },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={{ color: on ? c.onGreen : c.ink, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/* A small pitch with every place of the system; the own goal is at the bottom. */
function SpotPitch({ system, spotKey, onPick }: { system: FormationName; spotKey: string; onPick: (key: string) => void }) {
  const { c } = useTheme();
  const size = 34;
  return (
    <View style={{ aspectRatio: 0.72, width: "100%", backgroundColor: c.green, borderRadius: 12, marginTop: 6, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: "4%", right: "4%", top: "3%", bottom: "3%", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.55)" }} />
      <View style={{ position: "absolute", left: "4%", right: "4%", top: "50%", height: 1.5, backgroundColor: "rgba(255,255,255,0.55)" }} />
      <View style={{ position: "absolute", left: "30%", right: "30%", top: "3%", height: "13%", borderWidth: 1.5, borderTopWidth: 0, borderColor: "rgba(255,255,255,0.55)" }} />
      <View style={{ position: "absolute", left: "30%", right: "30%", bottom: "3%", height: "13%", borderWidth: 1.5, borderBottomWidth: 0, borderColor: "rgba(255,255,255,0.55)" }} />
      {FORMATIONS[system].map((spot) => {
        const on = spot.key === spotKey;
        return (
          <Pressable
            key={spot.key}
            onPress={() => onPick(spot.key)}
            hitSlop={6}
            style={{
              position: "absolute",
              left: `${spot.x}%`,
              top: `${spot.y}%`,
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
              borderRadius: size / 2,
              backgroundColor: on ? "#ffffff" : "rgba(255,255,255,0.18)",
              borderWidth: 1.5,
              borderColor: "#ffffff",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: "900", color: on ? "#0b7a44" : "#ffffff" }}>{spot.short}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
