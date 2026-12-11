import React from 'react';
import { motion } from 'framer-motion';
import { BadgePercent, Link2, ShieldCheck, Headphones } from 'lucide-react';
import { openSupport } from '../SupportWidget';

/** Host dashboard banner: 0% commission + quick actions. */
export default function ZeroCommissionCard({ onImport, onVerify }) {
    return (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-lime-500 text-white p-5" data-testid="zero-commission-card">
            <motion.span aria-hidden className="absolute inset-y-0 w-32 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                animate={{ x: ['-150%', '900%'] }} transition={{ duration: 4, repeat: Infinity, repeatDelay: 2 }} />
            <div className="relative flex items-start gap-3">
                <span className="rounded-2xl bg-white/20 p-2.5"><BadgePercent className="h-6 w-6" /></span>
                <div className="flex-1">
                    <p className="font-bold text-lg leading-tight">Host your property with 0% commission. It's free.</p>
                    <p className="text-sm text-white/85 mt-0.5">You keep 100% of your room price. GoBnB earns only from the guest service fee.</p>
                </div>
            </div>
            <div className="relative mt-4 grid grid-cols-3 gap-2">
                {[
                    { icon: Link2, label: 'Import listing', fn: onImport },
                    { icon: ShieldCheck, label: 'Verify documents', fn: onVerify },
                    { icon: Headphones, label: 'Host support', fn: () => openSupport({ category: 'listing' }) },
                ].map(({ icon: Icon, label, fn }) => (
                    <button key={label} onClick={fn} className="rounded-2xl bg-white/15 hover:bg-white/25 py-2.5 px-2 text-xs font-semibold flex flex-col items-center gap-1">
                        <Icon className="h-4 w-4" />{label}
                    </button>
                ))}
            </div>
        </motion.div>
    );
}
