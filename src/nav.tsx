import { createContext, useContext, useEffect, type ReactNode } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "./theme";
import { t } from "./i18n";

/*
 * The navigation of the app: a floating, rounded tab bar with the round
 * green Vest button beside it, round buttons at the top of Home, and the
 * menus they open. Same look as the "new style" artboards of the design.
 */

export type IconName = "home" | "stats" | "awards" | "profile" | "vest" | "plus" | "record" | "download" | "map" | "heart" | "gear" | "field" | "power" | "user" | "squad" | "whistle" | "calendar" | "bolt" | "search" | "star" | "pitch" | "radar";

export function Icon({ name, size = 22, color, width = 1.8 }: { name: IconName; size?: number; color: string; width?: number }) {
  const p = { fill: "none", stroke: color, strokeWidth: width, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "home" && <Path {...p} d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />}
      {name === "stats" && <Path {...p} d="M5 20V11M12 20V5M19 20v-7" />}
      {name === "awards" && (
        <>
          <Circle {...p} cx={12} cy={9} r={5} />
          <Path {...p} d="M8.5 13 7 21l5-3 5 3-1.5-8" />
        </>
      )}
      {name === "profile" && (
        <>
          <Circle {...p} cx={12} cy={8} r={4} />
          <Path {...p} d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </>
      )}
      {name === "vest" && <Path {...p} d="M8 3h2a2 2 0 0 0 4 0h2l3 4-2 3v11H7V10L5 7z" />}
      {name === "plus" && <Path {...p} d="M12 5v14M5 12h14" />}
      {name === "calendar" && <Path {...p} d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />}
      {name === "search" && (
        <>
          <Circle {...p} cx={11} cy={11} r={6.5} />
          <Path {...p} d="M16 16l4.5 4.5" />
        </>
      )}
      {name === "star" && <Path {...p} d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" />}
      {name === "pitch" && <Path {...p} d="M5 3h14v18H5zM5 12h14M9 3v3h6V3M9 21v-3h6v3M12 12m-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0" />}
      {name === "radar" && (
        <>
          <Circle {...p} cx={12} cy={12} r={8.5} />
          <Circle {...p} cx={12} cy={12} r={4.5} />
          <Path {...p} d="M12 12l6-6" />
        </>
      )}
      {name === "bolt" && <Path {...p} d="M13 3 5 14h6l-1 7 8-11h-6z" />}
      {name === "squad" && (
        <>
          <Circle {...p} cx={9} cy={8} r={3.5} />
          <Path {...p} d="M2.5 20c1-3.3 3.4-5 6.5-5s5.5 1.7 6.5 5" />
          <Circle {...p} cx={17} cy={9} r={2.8} />
          <Path {...p} d="M16.5 14.2c2.6.2 4.3 1.8 5 4.3" />
        </>
      )}
      {name === "whistle" && (
        <>
          <Circle {...p} cx={9} cy={14} r={6} />
          <Path {...p} d="M9 8h12v4h-6M3 4l3 3" />
        </>
      )}
      {name === "record" && (
        <>
          <Circle {...p} cx={12} cy={12} r={8} />
          <Circle cx={12} cy={12} r={3.5} fill={color} />
        </>
      )}
      {name === "download" && <Path {...p} d="M12 4v11M7 10l5 5 5-5M5 20h14" />}
      {name === "map" && <Path {...p} d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" />}
      {name === "heart" && <Path {...p} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />}
      {name === "gear" && (
        <>
          <Circle {...p} cx={12} cy={12} r={3} />
          <Path {...p} d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
        </>
      )}
      {name === "field" && (
        <>
          <Rect {...p} x={3} y={5} width={18} height={14} rx={1.5} />
          <Path {...p} d="M12 5v14" />
          <Circle {...p} cx={12} cy={12} r={2.5} />
        </>
      )}
      {name === "power" && <Path {...p} d="M12 3v9M6.3 7.3a8 8 0 1 0 11.4 0" />}
      {name === "user" && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Circle {...p} cx={12} cy={10} r={3} />
          <Path {...p} d="M6.5 18.5c1.4-2.2 3.3-3.3 5.5-3.3s4.1 1.1 5.5 3.3" />
        </>
      )}
    </Svg>
  );
}

export type Tab = "home" | "vest" | "stats" | "awards" | "profile" | "squad" | "training" | "search" | "players" | "shadow";

export type TabItem = { id: Tab; icon: IconName; label: string };

/** The round button on the right of the bar: the vest, or for scouts the shadow team. */
const VEST_ACTION: TabItem = { id: "vest", icon: "vest", label: "Vest: record, read and upload" };

export function TabBar({ tab, onTab, items, action = VEST_ACTION }: { tab: Tab; onTab: (tab: Tab) => void; items: TabItem[]; action?: TabItem }) {
  const { c, dark } = useTheme();
  const vestOn = tab === action.id;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 14, right: 14, bottom: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1,
          flexDirection: "row",
          gap: 2,
          padding: 5,
          borderRadius: 32,
          borderWidth: 1,
          borderColor: c.line,
          backgroundColor: dark ? "rgba(27,28,26,0.96)" : "rgba(255,255,255,0.96)",
          shadowColor: "#000",
          shadowOpacity: 0.12,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        }}
      >
        {items.map((item) => {
          const on = item.id === tab;
          const color = on ? c.green : dark ? c.ink : "#3d3a33";
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onTab(item.id)}
              style={{ flex: 1, minHeight: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: on ? (dark ? "#2b2c28" : "#ece9df") : "transparent" }}
            >
              <Icon name={item.icon} color={color} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 11, fontWeight: on ? "800" : "600", color, paddingHorizontal: 2 }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(action.label)}
        accessibilityState={{ selected: vestOn }}
        onPress={() => onTab(action.id)}
        style={({ pressed }) => ({
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: c.green,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: vestOn ? 4 : 0,
          borderColor: dark ? "#1f3a2b" : "#e6f2ea",
          opacity: pressed ? 0.85 : 1,
          shadowColor: "#0b7a44",
          shadowOpacity: 0.35,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        })}
      >
        <Icon name={action.icon} size={28} color={c.onGreen} width={2} />
      </Pressable>
    </View>
  );
}

/** A round button for the top of a page. */
export function RoundButton({ label, onPress, children, tint }: { label: string; onPress: () => void; children: ReactNode; tint?: boolean }) {
  const { c, dark } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 52,
        height: 52,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: tint ? (dark ? "#1f3a2b" : "#e6f2ea") : c.card,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export type MenuItem = { icon: IconName; label: string; onPress: () => void; danger?: boolean } | { heading: string } | "line";

/* A rounded menu that drops from the top left or right; tap outside to close. */
export function PopMenu({ visible, side, items, header, onClose }: { visible: boolean; side: "left" | "right"; items: MenuItem[]; header?: ReactNode; onClose: () => void }) {
  const { c, dark } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t("Close")} onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.18)" }}>
        <Pressable
          onPress={() => undefined}
          style={{
            position: "absolute",
            top: 118,
            [side]: 16,
            width: 296,
            paddingVertical: 10,
            borderRadius: 30,
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: dark ? "#1b1c1a" : "rgba(255,255,255,0.98)",
            shadowColor: "#000",
            shadowOpacity: 0.22,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 14 },
            elevation: 12,
          }}
        >
          {header}
          {items.map((item, index) => {
            if (item === "line") return <View key={index} style={{ height: 1, backgroundColor: c.line, marginVertical: 8, marginHorizontal: 22 }} />;
            if ("heading" in item)
              return (
                <Text key={index} style={{ fontSize: 13, fontWeight: "700", color: c.muted, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 2 }}>
                  {item.heading}
                </Text>
              );
            const color = item.danger ? c.error : c.ink;
            return (
              <Pressable
                key={index}
                accessibilityRole="menuitem"
                onPress={() => {
                  onClose();
                  item.onPress();
                }}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 22, minHeight: 50, opacity: pressed ? 0.6 : 1 })}
              >
                <Icon name={item.icon} size={24} color={color} />
                <Text style={{ fontSize: 18, fontWeight: "500", color }}>{item.label}</Text>
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* Full-screen pages (the field map) hide the floating tab bar while they are open. */
export const TabBarVisibility = createContext<(hidden: boolean) => void>(() => undefined);

export function useHideTabBar() {
  const setHidden = useContext(TabBarVisibility);
  useEffect(() => {
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden]);
}
