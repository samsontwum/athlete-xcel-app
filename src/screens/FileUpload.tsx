import { useEffect, useState } from "react";
import { View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { uploadFile } from "../upload";
import { UploadRing } from "../anim";
import { MatchQuestions, type MatchAnswers } from "../matchForm";
import { NO_MATCH_DETAILS } from "../shared/matchDetails";
import { plannedMatchAnswers } from "../matchDay";
import { useTheme } from "../theme";
import { Back, Button, Card, Choice, ErrorText, Label, Muted, Page, Strong, Title } from "../ui";
import { t } from "../i18n";

/*
 * For players with a GPS vest of another brand: upload the GPS file their
 * vest's app exports (GPX or TCX), as on the website's upload page. The
 * server reads the positions and calculates the numbers itself; a match
 * from such a file waits for an admin check before it counts for scouts.
 */

type Picked = { uri: string; name: string; size: number | null };

const ACCEPTED = /\.(gpx|tcx)$/i;

/** Opens the phone's file picker; null when the player cancels. */
export async function pickGpsFile(): Promise<Picked | { error: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: "*/*" });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (!ACCEPTED.test(asset.name)) return { error: t("Choose a GPX or TCX file. Export it from your vest's app first.") };
  return { uri: asset.uri, name: asset.name, size: asset.size ?? null };
}

export function OtherVestCard({ onPicked }: { onPicked: (file: Picked) => void }) {
  const [error, setError] = useState("");
  async function choose() {
    setError("");
    const picked = await pickGpsFile();
    if (!picked) return;
    if ("error" in picked) setError(picked.error);
    else onPicked(picked);
  }
  return (
    <Card>
      <Label>{t("Another GPS vest?")}</Label>
      <Strong>{t("Upload a GPS file")}</Strong>
      <Muted>{t("Export the session from your vest's app as a GPX or TCX file, then choose it here: from Files, a download or a message.")}</Muted>
      <Button label={t("Choose a file")} onPress={choose} secondary />
      {!!error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}

export default function FileUpload({ file, onBack, onUploaded }: { file: Picked; onBack: () => void; onUploaded: () => void }) {
  const { c } = useTheme();
  const [type, setType] = useState<"match" | "training">("match");
  const [answers, setAnswers] = useState<MatchAnswers>({ opponent: null, details: NO_MATCH_DETAILS });
  // The match planned on Match day: opponent and home or away are already filled in.
  useEffect(() => {
    plannedMatchAnswers().then((planned) => {
      if (planned) setAnswers((current) => (current.opponent || current.details.venue ? current : planned));
    });
  }, []);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function upload() {
    setError("");
    setState("busy");
    const result = await uploadFile(file.uri, type, type === "match" ? answers : undefined);
    if (result.ok) {
      setState("done");
      onUploaded();
    } else {
      setState("idle");
      setError(result.error === "signin" ? t("Please sign in again.") : t(result.error));
    }
  }

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{t("Upload a GPS file")}</Title>
      <Card>
        <Strong>{file.name}</Strong>
        {file.size !== null && <Muted>{file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} kB`}</Muted>}
        {state === "busy" ? (
          <UploadRing done={false} />
        ) : state === "done" ? (
          <UploadRing done label={t("Uploaded. You can see it on the platform.")} />
        ) : (
          <>
            <Label>{t("Type")}</Label>
            <Choice
              options={[
                { value: "match", label: t("Match") },
                { value: "training", label: t("Training") },
              ]}
              value={type}
              onChange={setType}
            />
            {type === "match" && (
              <>
                <View style={{ height: 1, backgroundColor: c.line, marginVertical: 6 }} />
                <Strong>{t("About the match")}</Strong>
                <Muted>{t("All optional. You can also fill them in later.")}</Muted>
                <MatchQuestions value={answers} onChange={setAnswers} ownMatch />
              </>
            )}
            <Button label={t("Upload to ATHLETE-XCEL")} onPress={upload} />
          </>
        )}
        {!!error && <ErrorText>{error}</ErrorText>}
      </Card>
      <Muted>
        {type === "match"
          ? t("A match from a file of another vest is checked by our team before it counts for scouts. You see it on your own page right away.")
          : t("A training shows on your page right away.")}
      </Muted>
      {state === "done" && <Button label={t("Back")} onPress={onBack} secondary />}
    </Page>
  );
}
