import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BORDERS, COLORS, FONTS, SHADOWS } from '../theme/tokens';
import { TaskTab } from '../types/task';

interface TabBarProps {
  activeTab: TaskTab;
  counts: Record<TaskTab, number>;
  onSelectTab: (tab: TaskTab) => void;
}

const TABS: { key: TaskTab; label: string; activeColor: string }[] = [
  { key: 'HARI_INI', label: 'HARI INI', activeColor: COLORS.yellow },
  { key: 'MENDATANG', label: 'MENDATANG', activeColor: COLORS.blue },
  { key: 'TERLEWAT', label: 'TERLEWAT', activeColor: COLORS.pink },
  { key: 'SELESAI', label: 'SELESAI', activeColor: COLORS.green },
];

export function TabBar({ activeTab, counts, onSelectTab }: TabBarProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.key;
        const count = counts[tab.key];
        const hasOverdueAlert = tab.key === 'TERLEWAT' && count > 0 && !isActive;

        return (
          <View key={tab.key} style={styles.tabWrap}>
            {isActive && <View pointerEvents="none" style={styles.shadow} />}
            <Pressable
              onPress={() => onSelectTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={[
                styles.tab,
                {
                  backgroundColor: isActive
                    ? tab.activeColor
                    : hasOverdueAlert
                      ? '#FFE4EC'
                      : COLORS.surface,
                  transform: isActive ? [{ translateX: 0 }, { translateY: 0 }] : [{ translateX: 1 }, { translateY: 1 }],
                },
              ]}
            >
              <Text style={styles.label}>{tab.label}</Text>
              <View
                style={[
                  styles.countPill,
                  {
                    backgroundColor:
                      tab.key === 'TERLEWAT' && count > 0 ? COLORS.ink : COLORS.canvas,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.countText,
                    {
                      color:
                        tab.key === 'TERLEWAT' && count > 0 ? COLORS.yellow : COLORS.ink,
                    },
                  ]}
                >
                  {count}
                </Text>
              </View>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingBottom: 8,
    paddingRight: 4,
  },
  tabWrap: {
    position: 'relative',
    paddingRight: SHADOWS.sm,
    paddingBottom: SHADOWS.sm,
  },
  shadow: {
    position: 'absolute',
    top: SHADOWS.sm,
    left: SHADOWS.sm,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.ink,
    borderRadius: BORDERS.radius,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: BORDERS.thin,
    borderColor: COLORS.ink,
    borderRadius: BORDERS.radius,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  label: {
    fontFamily: FONTS.heading,
    fontSize: 12,
    letterSpacing: 0.4,
    color: COLORS.ink,
  },
  countPill: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    minWidth: 20,
    alignItems: 'center',
  },
  countText: {
    fontFamily: FONTS.monoExtraBold,
    fontSize: 11,
  },
});
