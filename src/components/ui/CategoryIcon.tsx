import React from 'react';
import {
  Utensils,
  ShoppingCart,
  Baby,
  Home,
  Car,
  HeartPulse,
  ShoppingBag,
  Receipt,
  MoreHorizontal,
  WalletCards,
  CircleDollarSign,
  Gift,
  PlusCircle,
  Landmark,
  Building2,
  CreditCard,
  Banknote,
  PiggyBank,
  Wallet as WalletIcon,
  Sparkles,
  ArrowRightLeft,
  DollarSign,
  ShieldCheck,
  Zap,
  LucideProps,
} from 'lucide-react';

interface CategoryIconProps extends LucideProps {
  name: string;
}

const iconMap: Record<string, React.FC<LucideProps>> = {
  Utensils,
  ShoppingCart,
  Baby,
  Home,
  Car,
  HeartPulse,
  ShoppingBag,
  Receipt,
  MoreHorizontal,
  WalletCards,
  CircleDollarSign,
  Gift,
  PlusCircle,
  Landmark,
  Building2,
  CreditCard,
  Banknote,
  PiggyBank,
  Wallet: WalletIcon,
  Sparkles,
  ArrowRightLeft,
  DollarSign,
  ShieldCheck,
  Zap,
};

export const CategoryIcon: React.FC<CategoryIconProps> = ({ name, ...props }) => {
  const IconComponent = iconMap[name] || MoreHorizontal;
  return <IconComponent {...props} />;
};
