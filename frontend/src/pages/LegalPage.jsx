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
    ['Documents and AI checks', 'Hosts upload ID, address and ownership documents. They are stored privately and checked by an AI service (Anthropic Claude) and by our team only to verify the host. We keep only the last 4 characters of ID numbers in check results.'],
    ['Support chats', 'Messages you send to GoBnB support are stored so our team can help you. An AI assistant may write the first reply; you can ask for a person at any time.'],
    ['Your choices', 'You can edit your profile, change your password or delete your account from Account settings at any time.'],
    ['Contact', 'For privacy questions, write to the support email listed on the GoBnB website.'],
];

const TERMS = [
    ['Using GoBnB', 'You must be 18 or older and give true information. You are responsible for activity on your account.'],
    ['For guests', 'A booking request is held for 30 minutes while you pay. The host then accepts or declines it. If the host declines, you get a full refund.'],
    ['For hosts', 'Listings must be accurate and are reviewed by GoBnB before they go live. GoBnB charges hosts 0% commission: the host receives the full stay price after check-in. Hosts upload identity and property documents, which are checked automatically (AI) and by the GoBnB team.'],
    ['Fees', 'Guests pay a service fee shown before payment. This fee is how GoBnB earns; hosts pay no commission.'],
    ['Conduct', 'No discrimination, fake reviews, off-platform payments or damage to property. We may suspend accounts that break these rules.'],
    ['Reviews, messages and listings', 'GoBnB has zero tolerance for objectionable or abusive content: no hate, harassment, threats, sexual content, spam or scams in reviews, chat messages, photos or listings. Anyone can report content with the Report link, or block another user from the chat menu. Our team reviews every report within 24 hours, removes content that breaks these rules and suspends the accounts that posted it.'],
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
                {!isTerms && (
                    <section id="cookies" className="mt-10 bg-white rounded-xl border border-stone-200 p-5 scroll-mt-20">
                        <h2 className="text-xl font-semibold mb-3">Cookies and analytics</h2>
                        <p className="text-stone-600 mb-3"><b>Necessary</b> (always on): keep you signed in, protect against fraud, remember your cookie choice.</p>
                        <p className="text-stone-600 mb-3"><b>Analytics</b> (only if you accept): a random visitor id, pages you open, searches, listings viewed, booking steps, device and browser type, approximate time zone, referring site and IP address. Used to understand and improve GoBnB; kept up to 13 months. If you choose "Only necessary", we count page views without any id.</p>
                        <p className="text-stone-600 mb-3"><b>Marketing</b> (only if you accept): measure ads and offers.</p>
                        <p className="text-stone-600">You can change your choice at any time with the <button className="underline" onClick={() => window.dispatchEvent(new Event('gobnb:cookie-settings'))}>Cookie settings</button> link.</p>
                    </section>
                )}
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
