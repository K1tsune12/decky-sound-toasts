// Steam client notification types (EClientNotificationType) and how we group
// them into user-facing sound categories.
//
// The numeric values below are Steam's own EClientNotificationType enum,
// extracted from SteamDatabase/SteamTracking. A notification carries its type
// as `eType` on the notification object passed to
// NotificationStore.ProcessNotification.

import { Key } from './i18n';

export enum EClientNotificationType {
  Invalid = 0,
  DownloadComplete = 1,
  FriendInvite = 2,
  FriendInGame = 3,
  FriendOnline = 4,
  Achievement = 5,
  LowBattery = 6,
  SystemUpdate = 7,
  FriendMessage = 8,
  GroupChatMessage = 9,
  FriendInviteRollup = 10,
  FamilySharingDeviceAuthorizationChanged = 11,
  FamilySharingStopPlaying = 12,
  FamilySharingLibraryAvailable = 13,
  Screenshot = 14,
  CloudSyncFailure = 15,
  CloudSyncConflict = 16,
  IncomingVoiceChat = 17,
  ClaimSteamDeckRewards = 18,
  GiftReceived = 19,
  ItemAnnouncement = 20,
  HardwareSurvey = 21,
  LowDiskSpace = 22,
  BatteryTemperature = 23,
  DockUnsupportedFirmware = 24,
  PeerContentUpload = 25,
  CannotReadControllerGuideButton = 26,
  Comment = 27,
  Wishlist = 28,
  TradeOffer = 29,
  AsyncGame = 30,
  General = 31,
  HelpRequest = 32,
  OverlaySplashScreen = 33,
  BroadcastAvailableToWatch = 34,
  TimedTrialRemaining = 35,
  LoginRefresh = 36,
  MajorSale = 37,
  TimerExpired = 38,
  ModeratorMsg = 39,
  SteamInputActionSetChanged = 40,
  RemoteClientConnection = 41,
  RemoteClientStartStream = 42,
  StreamingClientConnection = 43,
  FamilyInvite = 44,
  PlaytimeWarning = 45,
  FamilyPurchaseRequest = 46,
  FamilyPurchaseRequestResponse = 47,
  ParentalFeatureRequest = 48,
  ParentalPlaytimeRequest = 49,
  GameRecordingError = 50,
  ParentalFeatureResponse = 51,
  ParentalPlaytimeResponse = 52,
  RequestedGameAdded = 53,
  ClipDownloaded = 54,
  GameRecordingStart = 55,
  GameRecordingStop = 56,
  GameRecordingUserMarkerAdded = 57,
  GameRecordingInstantClip = 58,
}

// User-facing categories, mirroring the kitsune-notifications plugin.
export type SoundCategory =
  | 'messages'
  | 'achievements'
  | 'screenshots'
  | 'friendOnline'
  | 'friendInGame'
  | 'general';

export const CATEGORY_ORDER: SoundCategory[] = [
  'messages',
  'achievements',
  'screenshots',
  'friendOnline',
  'friendInGame',
  'general',
];

// Translation keys for each category's title (see i18n.ts).
export const CATEGORY_LABELS: Record<SoundCategory, Key> = {
  messages: 'category.messages',
  achievements: 'category.achievements',
  screenshots: 'category.screenshots',
  friendOnline: 'category.friendOnline',
  friendInGame: 'category.friendInGame',
  general: 'category.general',
};

// eType -> category. Anything not listed falls back to 'general'.
const ETYPE_TO_CATEGORY: Partial<Record<EClientNotificationType, SoundCategory>> = {
  [EClientNotificationType.FriendMessage]: 'messages',
  [EClientNotificationType.GroupChatMessage]: 'messages',
  [EClientNotificationType.Comment]: 'messages',
  [EClientNotificationType.Achievement]: 'achievements',
  [EClientNotificationType.Screenshot]: 'screenshots',
  [EClientNotificationType.FriendOnline]: 'friendOnline',
  [EClientNotificationType.FriendInGame]: 'friendInGame',
};

export function categoryForEType(eType: number | undefined): SoundCategory {
  if (eType === undefined) return 'general';
  return ETYPE_TO_CATEGORY[eType as EClientNotificationType] ?? 'general';
}
