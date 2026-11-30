// Types & pure utilities (also available from "@openinary/ui/server" for RSC)
// The "use client" directive on this bundle is stamped by tsup.config.ts's
// banner, not written here — see the build tooling decision in the plan.
export type { MediaType, MediaFile, StorageFolder, StorageFile, StorageLevel } from "./types";
export { getMediaType } from "./media-type";
export { cn, encodePath, encodePathList, initials, isMac, toAbsoluteUrl } from "./lib/utils";
export { HttpError, assertOk } from "./lib/http-error";
export { Spinner } from "./ui/spinner";
export { Toaster } from "./ui/sonner";

// Provider
export {
  OpeninaryProvider,
  useOpeninary,
  type OpeninaryConfig,
  type OpeninaryFetch,
  type OpeninaryProviderProps,
} from "./provider/openinary-provider";

// Primitives. One copy of each: the apps and @openinary/dashboard import
// these instead of keeping their own.
export { Button, buttonVariants } from "./ui/button";
export { Input } from "./ui/input";
export { Label } from "./ui/label";
export { Separator } from "./ui/separator";
export { CircularProgress } from "./ui/circular-progress";
export * from "./ui/dropdown-menu";
export * from "./ui/tooltip";
export * from "./ui/sheet";
export * from "./ui/sidebar";
export * from "./ui/resizable";
export type { ImperativePanelHandle } from "react-resizable-panels";
export * from "./ui/form";
export { useIsMobile } from "./hooks/use-mobile";
export { ONBOARDED_COOKIE, SIDEBAR_COOKIE } from "./lib/cookies";
export { Badge, badgeVariants } from "./ui/badge";
export { Switch } from "./ui/switch";
export * from "./ui/dialog";
export * from "./ui/tabs";

// Leaf components
export { CopyInput } from "./ui/copy-input";
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
export { DefaultDialog } from "./components/default-dialog";
export { FieldErrors } from "./components/field-errors";
export { celebrate } from "./lib/celebrate";
export { BottomSheet } from "./components/bottom-sheet";
export {
  openQuickActions,
  QuickActions,
  type QuickAction,
} from "./components/quick-actions";
export { DeleteConfirmDialog } from "./components/delete-confirm-dialog";
export { RenameSection } from "./components/rename-section";
export { ColumnCountSlider, MIN_COLUMNS, MAX_COLUMNS } from "./components/column-count-slider";
export { VideoThumbnail } from "./components/video-thumbnail";
export { UserAvatar } from "./components/user-avatar";
// Re-exported as-is (no wrapper) so consumers keep border-beam's full prop
// surface — colorVariant, strength, brightness, duration, etc.
export {
  BorderBeam,
  type BorderBeamProps,
  type BorderBeamSize,
  type BorderBeamColorVariant,
  type BorderBeamTheme,
} from "border-beam";

// Queue widgets
export { JobStatusBadge, type JobStatus } from "./queue/job-status-badge";
export { JobProgressBar } from "./queue/job-progress-bar";
export { QueueStatsCards } from "./queue/queue-stats-cards";
export { QueueTable, type QueueJob as QueueTableJob } from "./queue/queue-table";

// Asset details tabs
export { formatFileSize, formatDate, getFileType } from "./details-sidebar/utils";
export { AssetTransformationsTab } from "./details-sidebar/asset-transformations-tab";
export { AssetPreview } from "./details-sidebar/asset-preview";
export { AssetDetailsSidebar } from "./details-sidebar/asset-details-sidebar";
export { useAssetDetails } from "./details-sidebar/use-asset-details";

// Storage/upload components
export { MoveToNavigator } from "./components/move-to-navigator";
export { BulkActionBarContent } from "./components/bulk-action-bar";
export { UploadSection } from "./components/upload-section";
export { CreateFolderSection } from "./components/create-folder-section";
export { DeleteFolderButton } from "./components/delete-folder-button";
export { UploadButtonWithDialog, UploadDialog } from "./components/upload-button-with-dialog";
export { CreateFolderButtonWithDialog } from "./components/create-folder-button-with-dialog";

// Data hooks
export { useStorageLevel, invalidateStorage, storageKeys } from "./hooks/use-storage-tree";
export { useStorageStats, useRecalculateStorageStats, useClearCache } from "./hooks/use-storage-stats";
export { useFolderSummaries, type FolderSummary } from "./hooks/use-folder-summaries";
export {
  useQueueEvents,
  type QueueJob,
  type QueueJobStatus,
  type QueueEventData,
} from "./hooks/use-queue-events";
export { useVideoStatus, type VideoStatus } from "./hooks/use-video-status";
export { usePreloadMedia, preloadMedia } from "./hooks/use-preload-media";
export { useHideThumbnails } from "./hooks/use-hide-thumbnails";

// Media grid
export { MediaGrid, type MediaGridProps } from "./media-grid";

// Settings dialog (composable shell + portable tabs)
export { SettingsDialog, type SettingsDialogProps, type SettingsNavItem } from "./settings/settings-dialog";
export { AppearanceTab } from "./settings/appearance-tab";
export {
  SettingsActions,
  SettingsField,
  SettingsFields,
  SettingsList,
  SettingsRow,
  SettingsSection,
  settingsFieldClass,
  settingsFieldLabelClass,
} from "./settings/settings-section";
export {
  UsageCell,
  UsageDashboard,
  UsageTable,
  UsageTime,
  type UsageColumn,
  type UsageCount,
  type UsageEvent,
} from "./settings/usage-dashboard";
export { StorageTab } from "./settings/storage-tab";
export {
  ApiKeyScope,
  ApiKeysCard,
  CreateApiKeyDialog,
  ApiTile,
  ApiAccessCard,
  ApiKeyField,
  type ApiKeyItem,
} from "./settings/api-keys-card";

// First-run onboarding (cloud and self-hosted)
export {
  ImagePicker,
  Onboarding,
  OnboardingBackdrop,
  toSquareDataUrl,
  rememberOnboarded,
  onboardingSteps,
  ONBOARDING_JOINING_ROLE,
  ONBOARDING_SOLO_ROLES,
  ONBOARDING_SOURCES,
  ONBOARDING_TEAM_SIZES,
  ONBOARDING_USE_CASES,
  type OnboardingAnswers,
  type OnboardingInvite,
  type OnboardingInviteRole,
  type OnboardingPlan,
  type OnboardingProps,
  type OnboardingStepId,
  type OnboardingVariant,
} from "./onboarding/onboarding";

// File uploader (presigned direct upload)
export { FileUploader, type FileUploaderProps } from "./file-uploader/file-uploader";
export {
  useFileUpload,
  validateFile,
  DEFAULT_ACCEPT,
  DEFAULT_MAX_SIZE,
  type SignedUpload,
  type UploadedFile,
  type FileUploadStatus,
  type FileUploadState,
  type UploadFileError,
  type UseFileUploadOptions,
} from "./file-uploader/use-file-upload";
