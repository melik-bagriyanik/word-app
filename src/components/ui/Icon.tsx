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
  ChevronLeft,
  Flame,
  House,
  Layers,
  Sparkles,
  User,
  Volume2,
} from 'lucide-react-native';

export type { LucideIcon } from 'lucide-react-native';
