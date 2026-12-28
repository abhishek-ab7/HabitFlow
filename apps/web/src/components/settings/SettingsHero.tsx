'use client';

import { motion } from 'framer-motion';
import { Camera } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAvatarById } from '@/lib/avatars';
import { useUserStore } from '@/lib/stores/user-store';

interface SettingsHeroProps {
    avatarId: string;
    onAvatarClick: () => void;
    className?: string;
}

export function SettingsHero({
    avatarId,
    onAvatarClick,
    className,
}: SettingsHeroProps) {
    const { displayName, email } = useUserStore();
    const currentAvatar = getAvatarById(avatarId);

    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
                'relative overflow-hidden surface-hero p-5 sm:p-6',
                className
            )}
        >
            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-6">
                {/* Avatar + Identity */}
                <div className="flex flex-col sm:flex-row items-center gap-5 min-w-0">
                    <button
                        type="button"
                        onClick={onAvatarClick}
                        aria-label="Change profile avatar"
                        className="relative group shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <div className={cn(
                            'relative h-20 w-20 sm:h-22 sm:w-22 rounded-full ring-2 ring-border overflow-hidden transition-transform group-hover:scale-[1.03] flex items-center justify-center bg-gradient-to-br',
                            currentAvatar.bgGradient
                        )}>
                            <img
                                src={currentAvatar.src}
                                alt={currentAvatar.name}
                                className="h-16 w-16 sm:h-18 sm:w-18 object-contain"
                            />
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 p-1.5 bg-card border border-border rounded-full text-muted-foreground group-hover:text-foreground shadow-xs transition-colors">
                            <Camera className="h-3.5 w-3.5" />
                        </span>
                    </button>

                    <div className="text-center sm:text-left space-y-1 min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                            {displayName || 'Your Name'}
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground font-medium max-w-md">
                            {email ? `${email} · ` : ''}Personal Life &amp; Finance preferences and backups.
                        </p>
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

