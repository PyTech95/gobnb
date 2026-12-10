import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { LOGO_URL } from '../lib/brand';

// Starter text only. Have it reviewed by a lawyer before going live.
const PRIVACY = [
    ['What we collect', 'Your name, email, phone number, profile photo, bookings, messages, reviews and the listing details hosts add. Hosts also give bank or UPI details for payouts, which we store encrypted.'],
    ['How we use it', 'To run your account, process bookings and payments, connect guests with hosts, send booking updates, prevent fraud and improve GoBnB.'],
    ['Payments', 'Card, UPI and net banking payments are handled by Razorpay. GoBnB does not store your card details.'],
    ['Sharing', 'Hosts see the name and booking details of guests who book with them. Check-in details (address notes, Wi-Fi) are shown to guests only after a booking is confirmed. We do not sell personal data.'],
    ['Your choices', 'You can edit your profile, change your password or delete your account from Account settings at any time.'],
    ['Contact', 'For privacy questions, write to the support email listed on the GoBnB website.'],
];

const TERMS = [
    ['Using GoBnB', 'You must be 18 or older and give true information. You are responsible for activity on your account.'],
    ['For guests', 'A booking request is held for 30 minutes while you pay. The host then accepts or declines it. If the host declines, you get a full refund.'],
    ['For hosts', 'Listings must be accurate and are reviewed by GoBnB before they go live. GoBnB keeps a service commission from each booking and pays out the rest after check-in.'],
    ['Fees', 'Guests pay a service fee shown before payment. The fee percentage and host commission are set by GoBnB and shown on every booking.'],
    ['Conduct', 'No discrimination, fake reviews, off-platform payments or damage to property. We may suspend accounts that break these rules.'],
];

const CANCELLATION = [
    ['Flexible', 'Full refund if cancelled at least 1 day before check-in.'],
    ['Moderate', 'Full refund at least 5 days before check-in, 50% refund at least 1 day before.'],
    ['Strict', 'Full refund at least 14 days before check-in, 50% refund at least 7 days before.'],
];

const Section = ({ title, body }) => (
    <section className="mb-6">
        <h2 className="text-lg font-semibold mb-1">{title}</h2>
        <p className="text-stone-600 leading-relaxed">{body}</p>
    </section>
);

const LegalPage = () => {
    const { pathname, hash } = useLocation();
    const isTerms = pathname.startsWith('/terms');
    useEffect(() => {
        if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
        else window.scrollTo(0, 0);
    }, [hash, pathname]);

    return (
        <div className="min-h-screen bg-stone-50">
            <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
                <div className="max-w-3xl mx-auto px-4 h-16 flex items-center gap-3">
                    <Link to="/" aria-label="Back to home" className="p-2 -ml-2 rounded-full hover:bg-stone-100"><ChevronLeft className="h-5 w-5" /></Link>
                    <img src={LOGO_URL} alt="GoBnB" className="h-8" />
                </div>
            </header>
            <main className="max-w-3xl mx-auto px-4 py-8">
                <h1 className="text-3xl font-bold mb-2">{isTerms ? 'Terms of Service' : 'Privacy Policy'}</h1>
                <p className="text-sm text-stone-500 mb-8">Last updated: December 2026</p>
                {(isTerms ? TERMS : PRIVACY).map(([t, b]) => <Section key={t} title={t} body={b} />)}
                {isTerms && (
                    <section id="cancellation" className="mt-10 bg-white rounded-xl border border-stone-200 p-5">
                        <h2 className="text-xl font-semibold mb-3">Cancellation policies</h2>
                        <p className="text-stone-600 mb-4">Each listing shows its policy. The guest service fee is refunded only on a full refund. Cancelling a request the host has not yet accepted always gives a full refund.</p>
                        <ul className="space-y-2">
                            {CANCELLATION.map(([t, b]) => <li key={t}><span className="font-medium">{t}:</span> <span className="text-stone-600">{b}</span></li>)}
                        </ul>
                    </section>
                )}
                <p className="text-sm text-stone-500 mt-10">
                    See also: {isTerms ? <Link className="underline" to="/privacy">Privacy Policy</Link> : <Link className="underline" to="/terms">Terms of Service</Link>}
                </p>
            </main>
        </div>
    );
};

export default LegalPage;
