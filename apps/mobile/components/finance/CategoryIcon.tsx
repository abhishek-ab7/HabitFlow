import React from 'react';
import {
  Banknote,
  Bed,
  BookOpen,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gift,
  HeartHandshake,
  HeartPulse,
  Home,
  Landmark,
  MoreHorizontal,
  PieChart,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react-native';

export interface CategoryIconProps {
  name?: string;
  size?: number;
  color?: string;
}

const CATEGORY_ICON_MAP = {
  Utensils,
  ShoppingBasket,
  HeartPulse,
  Zap,
  HeartHandshake,
  ShoppingBag,
  Car,
  Landmark,
  Film,
  TrendingUp,
  Wallet,
  Smartphone,
  Banknote,
  CreditCard,
  Plane,
  Bed,
  Receipt,
  Tv,
  Gift,
  Coffee,
  Fuel,
  PieChart,
  MoreHorizontal,
  Tag,
  Home,
  BookOpen,
  Dumbbell,
  Flame,
} as const;

export function CategoryIcon({
  name,
  size = 18,
  color = '#64748b',
}: CategoryIconProps): React.JSX.Element {
  const Icon =
    name && name in CATEGORY_ICON_MAP
      ? CATEGORY_ICON_MAP[name as keyof typeof CATEGORY_ICON_MAP]
      : Wallet;
  return <Icon size={size} color={color} />;
}
