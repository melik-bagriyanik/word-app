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
import {
  Briefcase,
  GraduationCap,
  Heart,
  House,
  Leaf,
  Palette,
  Plane,
  Smile,
  Sun,
  Users,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';

import type { Category } from '@/constants/categories';

export {
  ArrowDownAZ,
  ArrowRight,
  Ban,
  Bell,
  BellOff,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  Brain,
  Briefcase,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Flag,
  Flame,
  GraduationCap,
  Heart,
  House,
  Languages,
  Layers,
  Leaf,
  Lightbulb,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Minus,
  Palette,
  Pause,
  Plane,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Shuffle,
  Smile,
  Sparkles,
  Square,
  SquareCheck,
  Sun,
  Target,
  Trash2,
  Type,
  Undo2,
  User,
  Users,
  UtensilsCrossed,
  Volume2,
  Wallet,
  X,
  Zap,
} from 'lucide-react-native';

export type { LucideIcon } from 'lucide-react-native';

/** The icon for each category, by the name stored in src/constants/categories.ts. */
const CATEGORY_ICONS: Record<Category['icon'], LucideIcon> = {
  Sun,
  House,
  UtensilsCrossed,
  Plane,
  Leaf,
  Briefcase,
  Wallet,
  Heart,
  Smile,
  Users,
  GraduationCap,
  Palette,
};

export function categoryIcon(category: Category): LucideIcon {
  return CATEGORY_ICONS[category.icon];
}

// Stories: word info in the picker, the review hand-off, failed generation.
export { CircleAlert, Info, Repeat } from 'lucide-react-native';

// Saved list, browsing and statistics: unsave, unknown link, best streak, early days.
export { BookmarkMinus, SearchX, Sprout, Trophy } from 'lucide-react-native';

// Settings and profile.
export { Code, Database, ImageOff, MessageSquareWarning, RefreshCw, ShieldCheck, Vibrate } from 'lucide-react-native';

// The word tree and the notebook.
export { NotebookPen, Search, TreeDeciduous } from 'lucide-react-native';
