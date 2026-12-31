import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import MapView, { Marker, Polygon, type Region } from "react-native-maps";
import * as Location from "expo-location";
import {
  deleteClubField,
  frameOf,
  loadClubFields,
  loadFields,
  loadMyClub,
  makeField,
  middlePosition,
  saveFields,
  shareField,
  shapeProblem,
  sizeProblem,
  LENGTH_RANGE,
  WIDTH_RANGE,
  type Corners,
  type Field,
  type LatLon,
  type MyClub,
} from "../fields";
import { useTheme } from "../theme";
import { Back, Button, Card, ErrorText, Input, Muted, Page, Section, Strong, Title } from "../ui";
import { Pill } from "../matchForm";
import { t } from "../i18n";
import { searchPlaces, type Place } from "../placeSearch";
import { loadMyVest } from "../myVest";
import { VestConnection } from "../vest";
import { useHideTabBar } from "../nav";

/*
 * My fields and the fields of my club, and a new field marked on the
 * satellite map by tapping its four corners in order, then a name. Like
 * "Mark on the map" in the Action Tracer app. The club's owner and staff
 * can share a field with the whole squad; my own fields stay on my phone.
 */
export default function Fields({ onBack, startNew }: { onBack?: () => void; startNew?: boolean }) {
  const { c } = useTheme();
  const [fields, setFields] = useState<Field[] | null>(null);
  const [clubFields, setClubFields] = useState<Field[]>([]);
  const [club, setClub] = useState<MyClub | null>(null);
  const [editing, setEditing] = useState(!!startNew);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    loadFields().then(setFields);
    loadClubFields().then(setClubFields);
    loadMyClub().then(setClub);
  }, []);

  const staff = !!club?.staff;

  async function keepOnPhone(field: Field) {
    const next = [...(fields ?? []), field];
    await saveFields(next);
    setFields(next);
  }

  async function add(field: Field, share: boolean) {
    setEditing(false);
    if (share && club?.staff) {
      setBusy(field.id);
      const saved = await shareField(field, club.clubId);
      setBusy(null);
      if (typeof saved !== "string") {
        setClubFields(await loadClubFields());
        return;
      }
      Alert.alert(t(saved), t("The field is saved on this phone instead."));
    }
    await keepOnPhone(field);
  }

  async function share(field: Field) {
    if (!club?.staff) return;
    setBusy(field.id);
    const saved = await shareField(field, club.clubId);
    setBusy(null);
    if (typeof saved === "string") {
      Alert.alert(t(saved));
      return;
    }
    const next = (fields ?? []).filter((f) => f.id !== field.id);
    await saveFields(next);
    setFields(next);
    setClubFields(await loadClubFields());
  }

  function remove(field: Field) {
    Alert.alert(t("Delete this field?"), field.name, [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: async () => {
          const next = (fields ?? []).filter((f) => f.id !== field.id);
          await saveFields(next);
          setFields(next);
        },
      },
    ]);
  }

  function removeClubField(field: Field) {
    Alert.alert(t("Delete this club field?"), t("{name} disappears for everyone in the squad.", { name: field.name }), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: async () => {
          setBusy(field.id);
          const ok = await deleteClubField(field.id);
          setBusy(null);
          if (!ok) Alert.alert(t("Could not delete the field. Check your internet connection."));
          setClubFields(await loadClubFields());
        },
      },
    ]);
  }

  if (editing) return <MarkField onCancel={() => setEditing(false)} onSave={add} canShare={staff} />;

  const size = (field: Field) => `${Math.round(field.lengthM)} × ${Math.round(field.widthM)} m`;
  const action = (label: string, onPress: () => void, id: string) => (
    <Pressable onPress={onPress} disabled={busy === id} hitSlop={6} style={{ paddingTop: 4 }}>
      <Text style={{ color: c.green, fontWeight: "700", fontSize: 14 }}>{busy === id ? t("One moment…") : label}</Text>
    </Pressable>
  );

  return (
    <Page>
      {onBack && <Back onPress={onBack} />}
      {onBack && <Title>{t("My fields")}</Title>}
      <Muted>{t("A field tells the platform where the lines are, so it can draw the heat map and the replay.")}</Muted>
      <Button label={t("New field")} onPress={() => setEditing(true)} />

      {(club || clubFields.length > 0) && (
        <>
          <Section>{t("Fields of your club")}</Section>
          <Muted>
            {staff
              ? t("Shared with your whole squad: every player gets these fields in the app.")
              : t("Your trainer shares these fields with the squad.")}
          </Muted>
          {clubFields.length === 0 && <Muted>{t("No club fields yet.")}</Muted>}
          {clubFields.map((field) => (
            <Card key={field.id}>
              <Strong>{field.name}</Strong>
              <Muted>{size(field)}</Muted>
              {staff && action(t("Delete for the squad"), () => removeClubField(field), field.id)}
            </Card>
          ))}
          <Section>{t("Only on this phone")}</Section>
        </>
      )}

      {fields?.length === 0 && <Muted>{t("No fields yet.")}</Muted>}
      {fields?.map((field) => (
        <Card key={field.id}>
          <Strong>{field.name}</Strong>
          <Muted>{size(field)}</Muted>
          <View style={{ flexDirection: "row", gap: 18 }}>
            {staff && action(t("Share with the squad"), () => share(field), field.id)}
            <Pressable onPress={() => remove(field)} style={{ paddingTop: 4 }}>
              <Muted>{t("Delete")}</Muted>
            </Pressable>
          </View>
        </Card>
      ))}
    </Page>
  );
}

const STEPS = ["Top left", "Top right", "Bottom right", "Bottom left"] as const;
const KEYS: (keyof Corners)[] = ["topLeft", "topRight", "bottomRight", "bottomLeft"];
type Mode = "map" | "vest";

/*
 * Two ways to mark the corners:
 * - on the map: move the map until the cross is on the corner, then "Set corner
 *   here" (more precise than tapping with a finger), or tap the map;
 * - with the vest: stand on each corner flag; the middle of 12
 *   positions of the vest's own GPS (like "By device" in the Action Tracer app).
 */
function MarkField({ onCancel, onSave, canShare }: { onCancel: () => void; onSave: (field: Field, share: boolean) => void; canShare: boolean }) {
  const { c } = useTheme();
  useHideTabBar();
  const map = useRef<MapView>(null);
  const vest = useRef<VestConnection | null>(null);
  const [mode, setMode] = useState<Mode>("map");
  const [points, setPoints] = useState<LatLon[]>([]);
  const [name, setName] = useState("");
  // Trainers share a new field with the squad unless they choose otherwise.
  const [shareIt, setShareIt] = useState(true);
  const [here, setHere] = useState<LatLon | null>(null);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [vestState, setVestState] = useState<"off" | "connecting" | "ready" | "measuring" | "nofix" | "novest" | "error" | "lost">("off");
  const gone = useRef(false);
  const initial: Region = { latitude: 50.85, longitude: 4.35, latitudeDelta: 3, longitudeDelta: 3 };

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setHere({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        zoomTo({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      } catch {
        // Without the location, the player moves the map himself.
      }
    })();
    return () => {
      gone.current = true;
      vest.current?.disconnect();
    };
  }, []);

  function zoomTo(p: LatLon, delta = 0.0025) {
    map.current?.animateToRegion({ ...p, latitudeDelta: delta, longitudeDelta: delta }, 500);
  }

  async function search() {
    Keyboard.dismiss();
    setSearching(true);
    const found = await searchPlaces(query, here);
    setSearching(false);
    setPlaces(found);
    if (found.length === 1) goTo(found[0]);
  }

  function goTo(place: Place) {
    setPlaces(null);
    zoomTo(place, 0.003);
  }

  function addPoint(p: LatLon) {
    setPoints((list) => (list.length < 4 ? [...list, p] : list));
  }

  async function setHereFromCross() {
    const camera = await map.current?.getCamera();
    if (camera?.center) addPoint({ latitude: camera.center.latitude, longitude: camera.center.longitude });
  }

  async function connectVest() {
    setMode("vest");
    if (vestState === "connecting" || vestState === "measuring") return;
    if (vest.current?.connected) return;
    await vest.current?.disconnect();
    vest.current = null;
    const mine = await loadMyVest();
    if (!mine) return setVestState("novest");
    setVestState("connecting");
    const connection = new VestConnection(mine.id, mine.code);
    try {
      await connection.connect();
      // The screen was closed while connecting: let the vest go again.
      if (gone.current) return void connection.disconnect();
      vest.current = connection;
      setVestState("ready");
    } catch {
      if (!gone.current) setVestState("error");
    }
  }

  async function measureCorner() {
    if (!vest.current) return;
    setVestState("measuring");
    const samples: LatLon[] = [];
    for (let i = 0; i < 12 && vest.current?.connected; i++) {
      const p = await vest.current.livePosition().catch(() => null);
      if (p) samples.push(p);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (gone.current) return;
    if (!vest.current?.connected) return setVestState("lost");
    if (samples.length < 6) return setVestState("nofix");
    const spot = middlePosition(samples);
    addPoint(spot);
    zoomTo(spot, 0.002);
    setVestState("ready");
  }

  const step = points.length;
  const corners: Corners | null =
    points.length === 4 ? { topLeft: points[0], topRight: points[1], bottomRight: points[2], bottomLeft: points[3] } : null;
  const frame = corners ? frameOf(corners) : null;
  const problem = frame ? sizeProblem(frame.lengthM, frame.widthM) : null;
  const shape = corners && !problem ? shapeProblem(corners) : null;
  const corner = step < 4 ? t(STEPS[step]) : "";
  const vestText: Record<typeof vestState, string> = {
    off: "",
    connecting: t("Connecting to your vest…"),
    ready: t("Walk to the corner flag and stand still on it."),
    measuring: t("Measuring… stand still for a few seconds."),
    nofix: t("The vest has no GPS yet. Wait until the light is blue and try again."),
    novest: t("Link your vest first (Vest tab), then come back."),
    error: t("The vest could not be reached. Turn it on and close the Action Tracer app."),
    lost: t("The connection with the vest was lost. Keep your phone close to the vest and try again."),
  };

  const panel = { backgroundColor: c.card, borderColor: c.line, borderWidth: 1, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } } as const;

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
        mapType="satellite"
        initialRegion={initial}
        showsUserLocation
        rotateEnabled={false}
        pitchEnabled={false}
        maxZoomLevel={21}
        onPress={(event) => {
          Keyboard.dismiss();
          setPlaces(null);
          if (mode === "map") addPoint(event.nativeEvent.coordinate);
        }}
      >
        {points.length >= 2 && <Polygon coordinates={points} strokeColor="#ffffff" strokeWidth={2} fillColor="rgba(11,122,68,0.25)" />}
        {points.map((point, index) => (
          <Marker
            key={KEYS[index]}
            coordinate={point}
            draggable
            pinColor={index < 2 ? "#0b7a44" : "#e0b34a"}
            title={t(STEPS[index])}
            onDragEnd={(event) => setPoints((list) => list.map((p, i) => (i === index ? event.nativeEvent.coordinate : p)))}
          />
        ))}
      </MapView>

      {mode === "map" && step < 4 && (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <View style={{ position: "absolute", width: 44, height: 2, backgroundColor: "#ffffff" }} />
            <View style={{ position: "absolute", width: 2, height: 44, backgroundColor: "#ffffff" }} />
            <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: "#e0b34a" }} />
          </View>
        </View>
      )}

      {/* Top: back, map or vest, and the search (only before the first corner). */}
      <View style={{ position: "absolute", left: 12, right: 12, top: 10, gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable onPress={onCancel} hitSlop={8} style={[panel, { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 }]}>
            <Text style={{ color: c.green, fontWeight: "800" }}>← {t("Back")}</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <View style={[panel, { flexDirection: "row", borderRadius: 999, padding: 3 }]}>
            {(["map", "vest"] as const).map((value) => {
              const on = mode === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => (value === "vest" ? connectVest() : setMode("map"))}
                  style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: on ? c.green : "transparent" }}
                >
                  <Text style={{ color: on ? c.onGreen : c.green, fontWeight: "800", fontSize: 13 }}>{value === "map" ? t("Map") : t("Vest")}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {mode === "map" && step === 0 && (
          <View style={[panel, { borderRadius: 14, overflow: "hidden" }]}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <TextInput
                placeholder={t("Search a club, sports park or address")}
                placeholderTextColor={c.muted}
                value={query}
                onChangeText={setQuery}
                returnKeyType="search"
                onSubmitEditing={search}
                autoCorrect={false}
                style={{ flex: 1, color: c.ink, fontSize: 15, paddingHorizontal: 14, paddingVertical: 11 }}
              />
              <Pressable onPress={search} disabled={query.trim().length < 3 || searching} style={{ paddingHorizontal: 14, paddingVertical: 11, opacity: query.trim().length < 3 ? 0.4 : 1 }}>
                {searching ? <ActivityIndicator color={c.green} /> : <Text style={{ color: c.green, fontWeight: "800" }}>{t("Search")}</Text>}
              </Pressable>
            </View>
            {places?.length === 0 && (
              <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
                <Muted>{t("Nothing found. Try the town or the street of the ground.")}</Muted>
              </View>
            )}
            {!!places?.length && (
              <ScrollView style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
                {places.map((place, index) => (
                  <Pressable key={`${place.latitude},${place.longitude},${index}`} onPress={() => goTo(place)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line }}>
                    <Strong>{place.label}</Strong>
                    {!!place.detail && <Muted>{place.detail}</Muted>}
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </View>

      {/* Bottom: one small panel with the step, the action and, at the end, the name. */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ position: "absolute", left: 12, right: 12, bottom: 12 }}>
        <View style={[panel, { borderRadius: 18, padding: 14, gap: 8 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flexDirection: "row", gap: 5 }}>
              {STEPS.map((label, index) => (
                <View
                  key={label}
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: index < step ? (index < 2 ? c.green : "#e0b34a") : "transparent", borderWidth: 1.5, borderColor: index === step ? c.green : index < step ? "transparent" : c.line }}
                />
              ))}
            </View>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: "800", color: c.ink }}>
              {step < 4 ? t("Corner {n} of 4: {corner}", { n: step + 1, corner }) : frame ? `${Math.round(frame.lengthM)} × ${Math.round(frame.widthM)} m` : ""}
            </Text>
            {!!points.length && (
              <Pressable onPress={() => setPoints((list) => list.slice(0, -1))} hitSlop={8}>
                <Text style={{ color: c.green, fontWeight: "800" }}>{t("Undo")}</Text>
              </Pressable>
            )}
          </View>

          {step === 0 && <Muted>{t("Top left and top right are one goal line (green pins); the other two are the opposite goal line. You can drag a pin to move it.")}</Muted>}
          {step < 4 && mode === "map" && <Button label={t("Set corner here: {corner}", { corner })} onPress={setHereFromCross} />}
          {step < 4 && mode === "vest" && (
            <>
              {!!vestText[vestState] && <Muted>{vestText[vestState]}</Muted>}
              {(vestState === "error" || vestState === "lost") && <Button label={t("Connect again")} onPress={connectVest} />}
              <Button
                label={vestState === "measuring" ? t("Measuring…") : t("I am on the corner: {corner}", { corner })}
                onPress={measureCorner}
                disabled={vestState !== "ready" && vestState !== "nofix"}
              />
            </>
          )}

          {problem && (
            <ErrorText>
              {problem === "length"
                ? t("The length must be between {min} and {max} m.", { min: LENGTH_RANGE[0], max: LENGTH_RANGE[1] })
                : t("The width must be between {min} and {max} m.", { min: WIDTH_RANGE[0], max: WIDTH_RANGE[1] })}
            </ErrorText>
          )}
          {shape && (
            <ErrorText>
              {shape === "turned"
                ? t("The goal line is longer than the sideline. Tap Undo and start again with the two corners of one goal line.")
                : t("These four corners do not make a rectangle. Drag the pins to the corners of the pitch.")}
            </ErrorText>
          )}
          {corners && !problem && !shape && (
            <>
              <Input placeholder={t("Name of the field, e.g. Main pitch Knesselare")} value={name} onChangeText={setName} maxLength={60} returnKeyType="done" />
              {canShare && (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pill on={shareIt} label={t("Share with the squad")} onPress={() => setShareIt(true)} />
                  <Pill on={!shareIt} label={t("Only on this phone")} onPress={() => setShareIt(false)} />
                </View>
              )}
              <Button label={t("Save")} onPress={() => corners && onSave(makeField(name, corners), canShare && shareIt)} disabled={!name.trim()} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
