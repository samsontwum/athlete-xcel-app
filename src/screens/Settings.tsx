import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, Pressable, Share, Switch, Text, View } from "react-native";
import { useTheme, type ThemeMode } from "../theme";
import { Back, Busy, Button, Card, Choice, ErrorText, Input, Label, Muted, Page, Strong, Title } from "../ui";
import { SITE_URL, supabase } from "../supabase";
import {
  DEFAULT_PREFERENCES,
  deleteMyAccount,
  downloadMyData,
  loadPlans,
  loadPreferences,
  loadPublicProfile,
  reportProblem,
  savePreferences,
  setPublicProfile,
  yearsSince,
  type NotificationPreferences,
  type PublicProfile,
} from "../account";
import { t } from "../i18n";

/*
 * The platform settings in the app: the same as Settings on the website
 * (account, notifications, public profile, password, plan, your data,
 * help), in short pages that fit a phone.
 */
type Part = "menu" | "account" | "notifications" | "public" | "security" | "plan" | "data" | "help";

export default function Settings({ userId, email, role }: { userId: string; email: string; role: string | null }) {
  const [part, setPart] = useState<Part>("menu");
  const back = () => setPart("menu");
  if (part === "account") return <Account email={email} role={role} userId={userId} onBack={back} />;
  if (part === "notifications") return <Notifications userId={userId} onBack={back} />;
  if (part === "public") return <PublicPage userId={userId} onBack={back} />;
  if (part === "security") return <Security onBack={back} />;
  if (part === "plan") return <Plan onBack={back} />;
  if (part === "data") return <MyData userId={userId} onBack={back} />;
  if (part === "help") return <Help userId={userId} onBack={back} />;
  return <Menu role={role} onOpen={setPart} />;
}

function Menu({ role, onOpen }: { role: string | null; onOpen: (part: Part) => void }) {
  const { mode, setMode } = useTheme();
  const rows: { part: Part; title: string; text: string }[] = [
    { part: "account", title: t("Account"), text: t("Basic information about your ATHLETE-XCEL account.") },
    { part: "notifications", title: t("Notifications"), text: t("Choose how ATHLETE-XCEL keeps you informed.") },
    ...(role === "player" ? [{ part: "public" as Part, title: t("Public profile"), text: t("One link for scouts and coaches.") }] : []),
    { part: "security", title: t("Password and security"), text: t("Change your password or log out everywhere.") },
    { part: "plan", title: t("Subscription"), text: t("View your plan and subscription details") },
    { part: "data", title: t("Your data"), text: t("Download your data or delete your account.") },
    { part: "help", title: t("Help"), text: t("Questions about the app, or report a problem.") },
  ];
  return (
    <Page>
      <Card>
        <Label>{t("Theme")}</Label>
        <Choice<ThemeMode>
          options={[
            { value: "system", label: t("Automatic") },
            { value: "light", label: t("Light") },
            { value: "dark", label: t("Dark") },
          ]}
          value={mode}
          onChange={setMode}
        />
        <Muted>{t("The app follows the language of your phone (Dutch, French or English).")}</Muted>
      </Card>
      {rows.map((row) => (
        <Row key={row.part} title={row.title} text={row.text} onPress={() => onOpen(row.part)} />
      ))}
      <Row title={t("Privacy policy")} onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} external />
      <Row title={t("Terms of use")} onPress={() => Linking.openURL(`${SITE_URL}/terms`)} external />
      <Button label={t("Sign out")} onPress={() => supabase.auth.signOut()} secondary />
    </Page>
  );
}

function Row({ title, text, onPress, external }: { title: string; text?: string; onPress: () => void; external?: boolean }) {
  const { c } = useTheme();
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Strong>{title}</Strong>
          {!!text && <Muted>{text}</Muted>}
        </View>
        <Text style={{ fontSize: 20, color: c.muted }}>{external ? "↗" : "›"}</Text>
      </View>
    </Card>
  );
}

function Sub({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{title}</Title>
      {children}
    </Page>
  );
}

function Done({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 14, color: c.green, fontWeight: "700" }}>{children}</Text>;
}

/* ---------- Account ---------- */

function Account({ email, role, userId, onBack }: { email: string; role: string | null; userId: string; onBack: () => void }) {
  const roleLabel = role === "player" ? t("Player") : role === "scout" ? t("Scout") : role === "club" ? t("Club") : t("Account");
  return (
    <Sub title={t("Account")} onBack={onBack}>
      <Card>
        <Label>{t("Email")}</Label>
        <Strong>{email || "—"}</Strong>
        <Label>{t("Account type")}</Label>
        <Strong>{roleLabel}</Strong>
      </Card>
      {role === "player" ? (
        <Muted>{t("Your name, photo and the rest of your passport: Profile, Me, Edit profile.")}</Muted>
      ) : (
        <NameCard userId={userId} />
      )}
    </Sub>
  );
}

function NameCard({ userId }: { userId: string }) {
  const [name, setName] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  useEffect(() => {
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => setName((data as { full_name: string | null } | null)?.full_name ?? ""));
  }, [userId]);
  async function save() {
    if (!name?.trim()) return;
    setState("saving");
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() }).eq("id", userId);
    setState(error ? "error" : "saved");
  }
  return (
    <Card>
      <Label>{t("Your name")}</Label>
      <Muted>{t("Shown in the app, for example to the players you call up.")}</Muted>
      {name === null ? (
        <Busy text={t("Loading…")} />
      ) : (
        <>
          <Input
            value={name}
            maxLength={80}
            onChangeText={(value) => {
              setName(value);
              setState("idle");
            }}
          />
          <Button label={state === "saving" ? t("Saving…") : t("Save")} onPress={save} disabled={state === "saving" || !name.trim()} />
          {state === "saved" && <Done>{t("Saved")}</Done>}
          {state === "error" && <ErrorText>{t("Saving did not work. Try again.")}</ErrorText>}
        </>
      )}
    </Card>
  );
}

/* ---------- Notifications ---------- */

function Notifications({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadPreferences(userId)
      .then(setPrefs)
      .catch(() => {
        setPrefs(DEFAULT_PREFERENCES);
        setError(t("Unable to load notification preferences."));
      });
  }, [userId]);

  async function toggle(key: keyof NotificationPreferences) {
    if (!prefs || saving) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await savePreferences(userId, next);
      setSaved(true);
    } catch {
      setPrefs(prefs);
      setError(t("Unable to save notification preferences."));
    } finally {
      setSaving(false);
    }
  }

  const channels: { key: keyof NotificationPreferences; title: string; text: string }[] = [
    { key: "in_app", title: t("In-app notifications"), text: t("Show important updates inside ATHLETE-XCEL.") },
    { key: "email", title: t("Email notifications"), text: t("Email delivery is prepared for a later notification phase.") },
  ];
  const kinds: { key: keyof NotificationPreferences; title: string; text: string }[] = [
    { key: "achievement_updates", title: t("Achievement updates"), text: t("Updates about achievements, awards and milestones.") },
    { key: "performance_updates", title: t("Performance updates"), text: t("Updates related to your performance and development.") },
    { key: "scouting_updates", title: t("Scouting updates"), text: t("Updates related to scouting activity and player discovery.") },
    { key: "platform_updates", title: t("Platform updates"), text: t("Important ATHLETE-XCEL product and platform updates.") },
  ];

  return (
    <Sub title={t("Notifications")} onBack={onBack}>
      {!prefs ? (
        <Busy text={t("Loading…")} />
      ) : (
        <>
          <Card>
            <Label>{t("Notification channels")}</Label>
            {channels.map((item) => (
              <Toggle key={item.key} title={item.title} text={item.text} value={prefs[item.key]} onChange={() => toggle(item.key)} />
            ))}
          </Card>
          <Card>
            <Label>{t("Notification preferences")}</Label>
            {kinds.map((item) => (
              <Toggle key={item.key} title={item.title} text={item.text} value={prefs[item.key]} onChange={() => toggle(item.key)} />
            ))}
          </Card>
          {!!error && <ErrorText>{error}</ErrorText>}
          {saved && <Done>{t("Notification preferences saved.")}</Done>}
        </>
      )}
    </Sub>
  );
}

function Toggle({ title, text, value, onChange }: { title: string; text: string; value: boolean; onChange: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>{title}</Text>
        <Muted>{text}</Muted>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.green, false: c.line }} />
    </View>
  );
}

/* ---------- Public profile ---------- */

function PublicPage({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [state, setState] = useState<PublicProfile | null | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadPublicProfile(userId).then(setState);
  }, [userId]);

  if (state === undefined)
    return (
      <Sub title={t("Public profile")} onBack={onBack}>
        <Busy text={t("Loading…")} />
      </Sub>
    );
  if (state === null)
    return (
      <Sub title={t("Public profile")} onBack={onBack}>
        <ErrorText>{t("Something went wrong. Try again in a moment.")}</ErrorText>
      </Sub>
    );

  const age = state.dateOfBirth ? yearsSince(state.dateOfBirth) : null;
  const isMinor = age !== null && age < 18;
  const link = state.slug ? `${SITE_URL}/p/${state.slug}` : null;

  async function save(enable: boolean) {
    if (!state) return;
    setBusy(true);
    setError("");
    try {
      const slug = await setPublicProfile(enable, isMinor ? { name: state.guardianName, email: state.guardianEmail, confirms: consent } : null);
      setState({ ...state, enabled: enable, slug: slug ?? state.slug });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Something went wrong. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sub title={t("Public profile")} onBack={onBack}>
      <Muted>
        {t(
          "Share one link with scouts and coaches. It shows your position, club, age group, photos and only the match data your club has confirmed. Your date of birth, contact details and self-reported matches stay private. The page is hidden from search engines."
        )}
      </Muted>
      <Card>
        <Label>{state.enabled ? t("Public") : t("Private")}</Label>
        {!state.dateOfBirth && <Muted>{t("Add your date of birth to your profile first, so we can show the right age group.")}</Muted>}

        {!!state.dateOfBirth && !state.enabled && isMinor && (
          <View style={{ gap: 8 }}>
            <Strong>{t("For players under 18")}</Strong>
            <Muted>{t("A parent or guardian must fill this in and agree before your profile can be public.")}</Muted>
            <Input placeholder={t("Parent or guardian name")} value={state.guardianName} onChangeText={(guardianName) => setState({ ...state, guardianName })} />
            <Input
              placeholder={t("Parent or guardian email")}
              value={state.guardianEmail}
              onChangeText={(guardianEmail) => setState({ ...state, guardianEmail })}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Check
              on={consent}
              onPress={() => setConsent(!consent)}
              text={t(
                "I am this player's parent or legal guardian and I agree that the information described above is shown on a public page. I can ask to make it private again at any time."
              )}
            />
          </View>
        )}

        {!!state.dateOfBirth &&
          (state.enabled ? (
            <>
              {link && (
                <>
                  <Muted>{link}</Muted>
                  <Button label={t("Share link")} onPress={() => Share.share({ message: link })} />
                  <Button label={t("View public page")} onPress={() => Linking.openURL(link)} secondary />
                </>
              )}
              <Button label={t("Make private")} onPress={() => save(false)} disabled={busy} secondary />
            </>
          ) : (
            <Button label={busy ? t("Saving…") : t("Make my profile public")} onPress={() => save(true)} disabled={busy || (isMinor && !consent)} />
          ))}
        {!!error && <ErrorText>{error}</ErrorText>}
      </Card>
    </Sub>
  );
}

function Check({ on, onPress, text }: { on: boolean; onPress: () => void; text: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 4 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.green, backgroundColor: on ? c.green : "transparent", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
        {on && <Text style={{ color: c.onGreen, fontWeight: "900", fontSize: 13 }}>✓</Text>}
      </View>
      <Text style={{ flex: 1, fontSize: 14, color: c.ink, lineHeight: 20 }}>{text}</Text>
    </Pressable>
  );
}

/* ---------- Password and security ---------- */

function Security({ onBack }: { onBack: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [logoutError, setLogoutError] = useState("");

  async function update() {
    setMessage("");
    setError("");
    if (password.length < 8) return setError(t("Your password must contain at least 8 characters."));
    if (password !== confirm) return setError(t("The passwords do not match."));
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) return setError(updateError.message || t("Unable to update your password."));
    setPassword("");
    setConfirm("");
    setMessage(t("Password updated successfully."));
  }

  async function logoutEverywhere() {
    setLogoutError("");
    const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
    if (signOutError) setLogoutError(signOutError.message || t("Unable to log out of all devices."));
  }

  return (
    <Sub title={t("Password and security")} onBack={onBack}>
      <Card>
        <Label>{t("Change password")}</Label>
        <Muted>{t("Choose a new password for your ATHLETE-XCEL account.")}</Muted>
        <Input placeholder={t("New password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" />
        <Input placeholder={t("Confirm new password")} value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" />
        <Button label={busy ? t("Updating...") : t("Update password")} onPress={update} disabled={busy} />
        {!!message && <Done>{message}</Done>}
        {!!error && <ErrorText>{error}</ErrorText>}
      </Card>
      <Card>
        <Label>{t("Active sessions")}</Label>
        <Muted>{t("Log out of ATHLETE-XCEL on every device where your account is currently signed in.")}</Muted>
        <Button label={t("Log out of all devices")} onPress={logoutEverywhere} secondary />
        {!!logoutError && <ErrorText>{logoutError}</ErrorText>}
      </Card>
    </Sub>
  );
}

/* ---------- Plan ---------- */

function Plan({ onBack }: { onBack: () => void }) {
  const [plan, setPlan] = useState<{ pilotOpen: boolean; plans: string[] } | null>(null);
  useEffect(() => {
    loadPlans().then(setPlan).catch(() => setPlan({ pilotOpen: true, plans: [] }));
  }, []);
  return (
    <Sub title={t("Subscription")} onBack={onBack}>
      {!plan ? (
        <Busy text={t("Loading…")} />
      ) : (
        <Card>
          <Strong>{plan.pilotOpen ? t("Pilot: everything is free") : t("Your plan")}</Strong>
          <Muted>
            {plan.pilotOpen
              ? t("During the pilot you can use every feature for free. Features marked PRO become paid after the pilot; we will let you know well in advance.")
              : plan.plans.length
                ? t("You have: {plans}.", { plans: plan.plans.join(", ") })
                : t("You use the free plan.")}
          </Muted>
          <Button label={t("See the plans and prices")} onPress={() => Linking.openURL(`${SITE_URL}/pricing`)} secondary />
        </Card>
      )}
    </Sub>
  );
}

/* ---------- Your data ---------- */

function MyData({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      await downloadMyData();
    } catch {
      setError(t("We couldn't prepare your data. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await deleteMyAccount(userId, confirm.trim());
      // Signed out: the app goes back to the start screen by itself.
    } catch {
      setDeleteError(t("We couldn't delete your account. Please try again or contact us."));
      setDeleteBusy(false);
    }
  }

  return (
    <Sub title={t("Your data")} onBack={onBack}>
      <Card>
        <Label>{t("Download your data")}</Label>
        <Muted>{t("Get a copy of everything ATHLETE-XCEL stores about you: your account, profile, match data, achievements and settings, as one file.")}</Muted>
        <Button label={busy ? t("Preparing...") : t("Download my data")} onPress={download} disabled={busy} secondary />
        {!!error && <ErrorText>{error}</ErrorText>}
      </Card>
      <Card>
        <Label>{t("Delete account")}</Label>
        <Muted>{t("Permanently delete your account and all data linked to it.")}</Muted>
        {!deleting ? (
          <Pressable onPress={() => setDeleting(true)} style={{ borderWidth: 1, borderColor: c.error, borderRadius: 999, paddingVertical: 12, alignItems: "center", marginTop: 4 }}>
            <Text style={{ color: c.error, fontWeight: "800" }}>{t("Delete my account")}</Text>
          </Pressable>
        ) : (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Strong>{t("This cannot be undone.")}</Strong>
            <Muted>• {t("Your profile, match data, achievements, photos and files are deleted.")}</Muted>
            <Muted>• {t("Your public profile link stops working.")}</Muted>
            <Muted>• {t("If you own a club on your own, the club and its roster are removed. Players keep their own accounts.")}</Muted>
            <Muted>{t("Want a copy first? Use \"Download my data\" above.")}</Muted>
            <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink, marginTop: 4 }}>{t("Type {word} to confirm", { word: "DELETE" })}</Text>
            <Input value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
            <Pressable
              onPress={remove}
              disabled={deleteBusy || confirm.trim() !== "DELETE"}
              style={{ backgroundColor: c.error, borderRadius: 999, paddingVertical: 13, alignItems: "center", opacity: deleteBusy || confirm.trim() !== "DELETE" ? 0.4 : 1 }}
            >
              <Text style={{ color: "#ffffff", fontWeight: "800" }}>{deleteBusy ? t("Deleting...") : t("Permanently delete my account")}</Text>
            </Pressable>
            <Button
              label={t("Cancel")}
              onPress={() => {
                setDeleting(false);
                setConfirm("");
                setDeleteError("");
              }}
              disabled={deleteBusy}
              secondary
            />
            {!!deleteError && <ErrorText>{deleteError}</ErrorText>}
          </View>
        )}
      </Card>
    </Sub>
  );
}

/* ---------- Help ---------- */

const QUESTIONS = [
  { q: "How do I link my vest?", a: "Switch your vest on, open the Vest tab and tap your vest in the list. The app remembers it as your vest, so next time it connects straight away." },
  { q: "How do I record a training?", a: "Switch the vest on outside and wait until it has GPS. Start the recording on the vest or in the Vest tab, and stop it after the training. Then read it in the Vest tab and upload it." },
  { q: "Why is a recording missing from the list?", a: "Recordings shorter than one minute, and recordings you removed from the list, are hidden. Tap the line under the list to show them again." },
  { q: "Why should I mark a field?", a: "A field tells the platform where the lines are, so it can draw the heat map and the replay. Mark it once under Profile, My fields; the app then picks the nearest field by itself." },
  { q: "Who sees my trainings?", a: "Your club and scouts can see your trainings; they never count for your score or rankings. Scouts never see the trainings of players under 13." },
];

const CATEGORIES = [
  { value: "General", label: "General problem" },
  { value: "Vest", label: "Vest" },
  { value: "Account", label: "Account" },
  { value: "Other", label: "Other" },
];

function Help({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  const [category, setCategory] = useState("General");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    setMessage("");
    setError("");
    if (!description.trim()) return setError(t("Please describe the problem before submitting."));
    setBusy(true);
    try {
      await reportProblem(userId, category, description.trim(), `App (${Platform.OS === "ios" ? "iPhone" : "Android"})`);
      setDescription("");
      setCategory("General");
      setMessage(t("Thanks. Your problem report has been submitted."));
    } catch {
      setError(t("Unable to submit your problem report. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sub title={t("Help")} onBack={onBack}>
      <Card>
        <Label>{t("How can we help you?")}</Label>
        {QUESTIONS.map((item, index) => (
          <View key={item.q} style={{ borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <Pressable onPress={() => setOpen(open === index ? null : index)} style={{ flexDirection: "row", gap: 10, paddingVertical: 12 }}>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.ink }}>{t(item.q)}</Text>
              <Text style={{ fontSize: 18, color: c.muted }}>{open === index ? "−" : "+"}</Text>
            </Pressable>
            {open === index && (
              <View style={{ paddingBottom: 12 }}>
                <Muted>{t(item.a)}</Muted>
              </View>
            )}
          </View>
        ))}
      </Card>
      <Card>
        <Label>{t("Report a Problem")}</Label>
        <Muted>{t("Tell us what went wrong and help us improve ATHLETE-XCEL.")}</Muted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
          {CATEGORIES.map((item) => {
            const on = category === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => setCategory(item.value)}
                style={{ borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : "transparent", borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 }}
              >
                <Text style={{ color: on ? c.onGreen : c.ink, fontWeight: "700", fontSize: 13 }}>{t(item.label)}</Text>
              </Pressable>
            );
          })}
        </View>
        <Input
          value={description}
          onChangeText={setDescription}
          placeholder={t("Tell us what happened...")}
          multiline
          style={{ minHeight: 110, textAlignVertical: "top" }}
        />
        <Button label={busy ? t("Submitting...") : t("Submit report")} onPress={submit} disabled={busy} />
        {!!message && <Done>{message}</Done>}
        {!!error && <ErrorText>{error}</ErrorText>}
      </Card>
    </Sub>
  );
}
