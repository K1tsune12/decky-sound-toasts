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
import { FC, useEffect, useState } from 'react';
import { FaBell } from 'react-icons/fa';

import { CATEGORY_LABELS, CATEGORY_ORDER, SoundCategory } from './categories';
import { LANGUAGE_NAMES, Lang, LangSetting, builtinSoundName, getLangSetting, initLanguage, setLangSetting, steamLanguageNow, t, useLanguage } from './i18n';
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
  useLanguage();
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
    ...builtins.map((b) => ({ data: `${BUILTIN_PREFIX}${b.id}`, label: builtinSoundName(b.id, b.name) })),
    { data: CUSTOM, label: fileChosen ? t('row.customNamed', { file: basename(cfg.path) }) : t('row.customFile') },
  ];
  const selected = cfg.path?.startsWith(BUILTIN_PREFIX) ? cfg.path : fileChosen ? CUSTOM : undefined;

  return (
    <PanelSection title={t(CATEGORY_LABELS[category])}>
      <PanelSectionRow>
        <ToggleField
          label={t('row.enabled')}
          disabled={!settings.soundEnabled}
          checked={cfg.enabled}
          onChange={(v) => onChange(saveCategorySound(category, { enabled: v }))}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem
          label={t('row.sound')}
          disabled={disabled}
          strDefaultLabel={t('row.chooseSound')}
          selectedOption={selected}
          rgOptions={options}
          onChange={(o) => (o.data === CUSTOM ? void pickFile() : setPath(o.data as string))}
        />
      </PanelSectionRow>
      {fileChosen && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={disabled} onClick={() => void pickFile()}>
            {t('row.changeFile')}
          </ButtonItem>
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <SliderField
          label={t('row.volume')}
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
          {t('row.test')}
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
}

function SettingsPanel() {
  useLanguage();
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
      <PanelSection title={t('main.title')}>
        <PanelSectionRow>
          <ToggleField
            label={t('main.enable')}
            checked={s.soundEnabled}
            onChange={(v) => update({ soundEnabled: v })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField
            label={t('main.debug')}
            description={t('main.debugDesc')}
            checked={s.debugLogEType}
            onChange={(v) => update({ debugLogEType: v })}
          />
        </PanelSectionRow>
      </PanelSection>

      {CATEGORY_ORDER.map((c) => (
        <CategorySoundRow key={c} category={c} settings={s} builtins={builtins} onChange={setS} />
      ))}

      <PanelSection title={t('preview.title')}>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() =>
              toaster.toast({
                title: 'Decky Sound Toasts',
                body: t('preview.toastBody'),
              })
            }
          >
            {t('preview.send')}
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
      <LanguageSection />
    </>
  );
}

/** Language: automatic (Steam's) or picked here. */
const LanguageSection: FC = () => {
  const lang = useLanguage();
  const [setting, setSetting] = useState<LangSetting>(getLangSetting);
  const [steamLang, setSteamLang] = useState<Lang>(lang);
  useEffect(() => {
    void steamLanguageNow().then(setSteamLang);
  }, []);
  return (
    <PanelSection title={t('lang.title')}>
      <PanelSectionRow>
        <DropdownItem
          label={t('lang.label')}
          rgOptions={[
            { data: 'auto', label: t('lang.auto', { lang: LANGUAGE_NAMES[steamLang] }) },
            { data: 'en', label: LANGUAGE_NAMES.en },
            { data: 'pt-BR', label: LANGUAGE_NAMES['pt-BR'] },
          ]}
          selectedOption={setting}
          onChange={(o) => {
            setSetting(o.data as LangSetting);
            void setLangSetting(o.data as LangSetting);
          }}
        />
      </PanelSectionRow>
    </PanelSection>
  );
};

export default definePlugin(() => {
  void initLanguage();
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
