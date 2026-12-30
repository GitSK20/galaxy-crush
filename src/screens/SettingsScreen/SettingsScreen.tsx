import React from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../types/game';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { GlossyButton } from '../../components/ui/GlossyButton';
import { SpaceIcon, SpaceIconName } from '../../components/ui/SpaceIcon';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const { progress, updateSettings, resetAllProgress } = useProgress();

  const handleReset = () => {
    Alert.alert('Reset Progress?', 'This will erase all completed levels, stars, and restore 500 coins.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          await resetAllProgress();
          audioService.play('button');
        },
      },
    ]);
  };

  return (
    <SpaceBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            style={({ pressed }) => [styles.backBtn, pressed && { transform: [{ scale: 0.92 }] }]}
            onPress={() => navigation.goBack()}
          >
            <SpaceIcon name="back" size={22} />
          </Pressable>
          <Text style={styles.title}>Settings</Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.card}>
          <SettingRow
            icon="sound"
            label="Sound Effects"
            value={progress.settings.soundEnabled}
            onChange={(v) => {
              updateSettings({ soundEnabled: v });
              if (v) audioService.play('button');
            }}
          />
          <SettingRow
            icon="music"
            label="Space Music"
            value={progress.settings.musicEnabled}
            onChange={(v) => updateSettings({ musicEnabled: v })}
          />
          <SettingRow
            icon="vibration"
            label="Vibration"
            value={progress.settings.vibrationEnabled}
            onChange={(v) => {
              updateSettings({ vibrationEnabled: v });
              if (v) audioService.hapticLight();
            }}
          />
          <SettingRow
            icon="star"
            label="Reduced Motion"
            subtitle={
              progress.settings.reducedMotion
                ? 'ON — Calmer hub & quick sector skip'
                : 'OFF — Full spaceflight & Sky Transit flight'
            }
            value={progress.settings.reducedMotion}
            onChange={(v) => updateSettings({ reducedMotion: v })}
            last
          />
        </View>

        <GlossyButton
          label="RESET GAME PROGRESS"
          variant="danger"
          height={52}
          depth={5}
          fontSize={15}
          onPress={handleReset}
          style={{ marginTop: 28 }}
        />

        <Text style={styles.footer}>Galaxy Crush v1.0 · Solar Galaxy Edition</Text>
      </SafeAreaView>
    </SpaceBackground>
  );
}

function SettingRow({
  icon,
  label,
  subtitle,
  value,
  onChange,
  last = false,
}: {
  icon: SpaceIconName;
  label: string;
  subtitle?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <View style={styles.rowLeft}>
        <SpaceIcon name={icon} size={26} />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.rowLabel}>{label}</Text>
          {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#334155', true: COLORS.cyan }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.panelBgLight,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFF',
  },
  card: {
    backgroundColor: COLORS.panelBg,
    borderRadius: RADII.xl,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    paddingHorizontal: 18,
    paddingVertical: 6,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(130, 198, 255, 0.16)',
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 10,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  rowSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  footer: {
    marginTop: 'auto',
    marginBottom: 20,
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
});
