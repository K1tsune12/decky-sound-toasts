import { FileSelectionType, call, definePlugin, openFilePicker, toaster } from '@decky/api';
import {
  ButtonItem,
  DropdownItem,
  PanelSection,
  PanelSectionRow,
  SliderField,
  ToggleField,
  staticClasses,
} from '@decky/ui';
import { useEffect, useState } from 'react';
import { FaBell } from 'react-icons/fa';

import { CATEGORY_LABELS, CATEGORY_ORDER, SoundCategory } from './categories';
import { NotifSettings, getSettings, saveCategorySound, saveSettings } from './settings';
import { SoundCustomizer } from './sound';

const AUDIO_EXTENSIONS = ['mp3', 'ogg', 'oga', 'opus', 'wav', 'm4a', 'aac', 'flac', 'webm'];
const START_PATH = '/home/deck';
const CUSTOM = '__file__';
const BUILTIN_PREFIX = 'builtin:';

interface BuiltinSound {
  id: string;
  name: string;
}

let sound: SoundCustomizer | undefined;

function basename(p: string): string {
  if (!p) return '';
  const parts = p.split('/');
  return parts[parts.length - 1] || p;
}

const isFilePath = (p: string) => !!p && !p.startsWith(BUILTIN_PREFIX);

function CategorySoundRow({
  category,
  settings,
  builtins,
  onChange,
}: {
  category: SoundCategory;
  settings: NotifSettings;
  builtins: BuiltinSound[];
  onChange: (next: NotifSettings) => void;
}) {
  const cfg = settings.sounds[category];
  const disabled = !settings.soundEnabled || !cfg.enabled;

  const setPath = (path: string) => {
    onChange(saveCategorySound(category, { path }));
    void sound?.preload(path); // warm cache so Test / notifications are instant
  };

  const pickFile = async () => {
    try {
      const res = await openFilePicker(
        FileSelectionType.FILE,
        isFilePath(cfg.path) ? cfg.path : START_PATH,
        true, // includeFiles
        true, // includeFolders — show folders so you can navigate into them
        undefined, // filter
        AUDIO_EXTENSIONS, // extension dropdown
        false, // showHiddenFiles
        true, // allowAllFiles — lets you switch off the audio filter if needed
      );
      if (res?.path) setPath(res.path);
    } catch {
      // picker cancelled — nothing to do
    }
  };

  const fileChosen = isFilePath(cfg.path);
  const options = [
    ...builtins.map((b) => ({ data: `${BUILTIN_PREFIX}${b.id}`, label: b.name })),
    { data: CUSTOM, label: fileChosen ? `Custom: ${basename(cfg.path)}` : 'Custom file…' },
  ];
  const selected = cfg.path?.startsWith(BUILTIN_PREFIX) ? cfg.path : fileChosen ? CUSTOM : undefined;

  return (
    <PanelSection title={CATEGORY_LABELS[category]}>
      <PanelSectionRow>
        <ToggleField
          label="Enabled"
          disabled={!settings.soundEnabled}
          checked={cfg.enabled}
          onChange={(v) => onChange(saveCategorySound(category, { enabled: v }))}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem
          label="Sound"
          disabled={disabled}
          strDefaultLabel="Choose a sound"
          selectedOption={selected}
          rgOptions={options}
          onChange={(o) => (o.data === CUSTOM ? void pickFile() : setPath(o.data as string))}
        />
      </PanelSectionRow>
      {fileChosen && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={disabled} onClick={() => void pickFile()}>
            Change file…
          </ButtonItem>
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <SliderField
          label="Volume"
          disabled={disabled}
          value={Math.round(cfg.volume * 100)}
          min={0}
          max={100}
          step={5}
          showValue
          onChange={(v) => onChange(saveCategorySound(category, { volume: v / 100 }))}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={!cfg.path} onClick={() => void sound?.playCategory(category)}>
          Test
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
}

function SettingsPanel() {
  const [s, setS] = useState<NotifSettings>(() => getSettings());
  const [builtins, setBuiltins] = useState<BuiltinSound[]>([]);

  useEffect(() => {
    call<[], BuiltinSound[] | { error: string }>('list_builtin_sounds')
      .then((res) => {
        if (Array.isArray(res)) setBuiltins(res);
      })
      .catch(() => {});
  }, []);

  const update = (patch: Partial<NotifSettings>) => setS(saveSettings(patch));

  return (
    <>
      <PanelSection title="Custom sounds">
        <PanelSectionRow>
          <ToggleField
            label="Enable custom notification sounds"
            checked={s.soundEnabled}
            onChange={(v) => update({ soundEnabled: v })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField
            label="Debug: log eType to console"
            description="Prints each notification's type id — use it to confirm the category mapping."
            checked={s.debugLogEType}
            onChange={(v) => update({ debugLogEType: v })}
          />
        </PanelSectionRow>
      </PanelSection>

      {CATEGORY_ORDER.map((c) => (
        <CategorySoundRow key={c} category={c} settings={s} builtins={builtins} onChange={setS} />
      ))}

      <PanelSection title="Preview">
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() =>
              toaster.toast({
                title: 'Decky Sound Toasts',
                body: 'This is a test notification.',
              })
            }
          >
            Send test notification
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
}

export default definePlugin(() => {
  sound = new SoundCustomizer();
  if (!sound.init()) {
    console.warn('[sound-toasts] custom sounds disabled this session (see logs above)');
  }

  return {
    name: 'Decky Sound Toasts',
    titleView: <div className={staticClasses.Title}>Decky Sound Toasts</div>,
    content: <SettingsPanel />,
    icon: <FaBell />,
    onDismount() {
      sound?.deinit();
      sound = undefined;
    },
  };
});
