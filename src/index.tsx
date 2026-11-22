import { FileSelectionType, call, definePlugin, openFilePicker, toaster } from '@decky/api';
import {
  ButtonItem,
  DialogBody,
  DialogButton,
  DialogFooter,
  DialogHeader,
  DropdownItem,
  Focusable,
  ModalRoot,
  PanelSection,
  PanelSectionRow,
  SliderField,
  ToggleField,
  showModal,
  staticClasses,
} from '@decky/ui';
import { CSSProperties, FC, useEffect, useState } from 'react';
import { FaBell } from 'react-icons/fa';

import { CATEGORY_LABELS, CATEGORY_ORDER, SoundCategory } from './categories';
import { LANGUAGE_NAMES, Lang, LangSetting, builtinSoundName, getLangSetting, initLanguage, setLangSetting, steamLanguageNow, t, useLanguage } from './i18n';
import { NotifSettings, getSettings, saveCategorySound, saveSettings } from './settings';
import { SoundCustomizer } from './sound';
import { UpdateCheckButton } from './updateCheck';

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

/** Sound picker, file, volume and test for one category (shown inside the Edit modal). */
function CategorySoundControls({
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
        true, // includeFolders: show folders so you can navigate into them
        undefined, // filter
        AUDIO_EXTENSIONS, // extension dropdown
        false, // showHiddenFiles
        true, // allowAllFiles: lets you switch off the audio filter if needed
      );
      if (res?.path) setPath(res.path);
    } catch {
      // picker cancelled, nothing to do
    }
  };

  const fileChosen = isFilePath(cfg.path);
  const options = [
    ...builtins.map((b) => ({ data: `${BUILTIN_PREFIX}${b.id}`, label: builtinSoundName(b.id, b.name) })),
    { data: CUSTOM, label: fileChosen ? t('row.customNamed', { file: basename(cfg.path) }) : t('row.customFile') },
  ];
  const selected = cfg.path?.startsWith(BUILTIN_PREFIX) ? cfg.path : fileChosen ? CUSTOM : undefined;

  return (
    <>
      <DropdownItem
        label={t('row.sound')}
        disabled={disabled}
        strDefaultLabel={t('row.chooseSound')}
        selectedOption={selected}
        rgOptions={options}
        onChange={(o) => (o.data === CUSTOM ? void pickFile() : setPath(o.data as string))}
      />
      {fileChosen && (
        <ButtonItem layout="below" disabled={disabled} onClick={() => void pickFile()}>
          {t('row.changeFile')}
        </ButtonItem>
      )}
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
      <ButtonItem layout="below" disabled={!cfg.path} onClick={() => void sound?.playCategory(category)}>
        {t('row.test')}
      </ButtonItem>
    </>
  );
}

/** Modal with one category's sound settings. Keeps its own copy of the settings and reports changes back. */
function CategoryEditModal({
  category,
  builtins,
  onChange,
  closeModal,
}: {
  category: SoundCategory;
  builtins: BuiltinSound[];
  onChange: (next: NotifSettings) => void;
  closeModal?: () => void;
}) {
  useLanguage();
  const [s, setS] = useState<NotifSettings>(() => getSettings());
  const change = (next: NotifSettings) => {
    setS(next);
    onChange(next);
  };
  return (
    <ModalRoot closeModal={closeModal}>
      <DialogHeader>{t(CATEGORY_LABELS[category])}</DialogHeader>
      <DialogBody>
        <CategorySoundControls category={category} settings={s} builtins={builtins} onChange={change} />
      </DialogBody>
      <DialogFooter>
        <DialogButton onClick={() => closeModal?.()}>{t('modal.close')}</DialogButton>
      </DialogFooter>
    </ModalRoot>
  );
}

/** Display name of the sound chosen for a category. */
function soundLabel(path: string, builtins: BuiltinSound[]): string {
  if (!path) return t('row.noSound');
  if (path.startsWith(BUILTIN_PREFIX)) {
    const id = path.slice(BUILTIN_PREFIX.length);
    return builtinSoundName(id, builtins.find((b) => b.id === id)?.name ?? id);
  }
  return basename(path);
}

const SMALL_BUTTON: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: '28px',
  padding: '0 8px',
  fontSize: '13px',
  lineHeight: '28px',
};

/** One compact row per category: enable toggle (with the sound's name) plus Test and Edit. */
function CategoryRow({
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

  const openEdit = () =>
    showModal(<CategoryEditModal category={category} builtins={builtins} onChange={onChange} />);

  return (
    <>
      <PanelSectionRow>
        <ToggleField
          label={t(CATEGORY_LABELS[category])}
          description={soundLabel(cfg.path, builtins)}
          disabled={!settings.soundEnabled}
          checked={cfg.enabled}
          onChange={(v) => onChange(saveCategorySound(category, { enabled: v }))}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <Focusable flow-children="horizontal" style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <DialogButton style={SMALL_BUTTON} disabled={!cfg.path} onClick={() => void sound?.playCategory(category)}>
            {t('row.test')}
          </DialogButton>
          <DialogButton style={SMALL_BUTTON} onClick={openEdit}>
            {t('row.edit')}
          </DialogButton>
        </Focusable>
      </PanelSectionRow>
    </>
  );
}

function SettingsPanel() {
  const lang = useLanguage();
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
          <SliderField
            label={t('main.masterVolume')}
            description={t('main.masterVolumeDesc')}
            disabled={!s.soundEnabled}
            value={s.masterVolume}
            min={0}
            max={100}
            step={5}
            showValue
            onChange={(v) => update({ masterVolume: v })}
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title={t('main.categories')}>
        {CATEGORY_ORDER.map((c) => (
          <CategoryRow key={c} category={c} settings={s} builtins={builtins} onChange={setS} />
        ))}
      </PanelSection>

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

      <PanelSection title={t('advanced.title')}>
        <PanelSectionRow>
          <ToggleField
            label={t('main.debug')}
            description={t('main.debugDesc')}
            checked={s.debugLogEType}
            onChange={(v) => update({ debugLogEType: v })}
          />
        </PanelSectionRow>
      </PanelSection>
      <LanguageSection />
      <PanelSection>
        <UpdateCheckButton repo="K1tsune12/decky-sound-toasts" pluginName="Decky Sound Toasts" lang={lang} />
      </PanelSection>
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
            { data: 'auto', label: t('lang.auto', { lang: steamLang }) },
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
