/**
 * Every icon in the app is re-exported here.
 *
 * Two reasons for the indirection: it keeps one consistent stroke set instead
 * of mixing icon families, and if the barrel import from `lucide-react-native`
 * ever costs us bundle size we switch to per-icon deep imports in this file
 * alone.
 *
 * Note: lucide v1 exports `House`, not `Home`.
 */
export {
  BookOpen,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  House,
  Languages,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  User,
  Volume2,
  X,
} from 'lucide-react-native';

export type { LucideIcon } from 'lucide-react-native';
