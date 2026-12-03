import { useState } from 'react';

export interface SampleAvatar {
  label: string;
  url: string;
}

export const SAMPLE_AVATARS: SampleAvatar[] = [
  {
    label: 'Nam năng động',
    url: 'https://api.dicebear.com/9.x/avataaars/svg?seed=MinhKhoi&backgroundColor=e0f2fe',
  },
  {
    label: 'Nữ thanh lịch',
    url: 'https://api.dicebear.com/9.x/lorelei/svg?seed=ThaoVy&backgroundColor=e0f2fe',
  },
  {
    label: 'Công nghệ',
    url: 'https://api.dicebear.com/9.x/avataaars/svg?seed=QuocHuy&backgroundColor=bae6fd',
  },
  {
    label: 'Tối giản',
    url: 'https://api.dicebear.com/9.x/lorelei/svg?seed=LanAnh&backgroundColor=dbeafe',
  },
  {
    label: 'Hiện đại',
    url: 'https://api.dicebear.com/9.x/avataaars/svg?seed=DucManh&backgroundColor=cffafe',
  },
  {
    label: 'Sáng tạo',
    url: 'https://api.dicebear.com/9.x/notionists/svg?seed=ShopNestPro&backgroundColor=e0f2fe',
  },
  {
    label: 'Thân thiện',
    url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=SunnyBuyer&backgroundColor=e0f2fe',
  },
  {
    label: 'Quản trị',
    url: 'https://api.dicebear.com/9.x/avataaars/svg?seed=ShopNestAdmin&backgroundColor=bae6fd',
  },
];

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-6 w-6 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-16 w-16 text-xl',
};

export function UserAvatar({ src, name, size = 'md', className = '' }: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  const initial = (name?.trim().charAt(0) || 'U').toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className={`shrink-0 rounded-full border border-sky-200 bg-sky-50 object-cover ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-sky-400 font-bold text-white ${SIZE_CLASSES[size]} ${className}`}
    >
      {initial}
    </span>
  );
}
