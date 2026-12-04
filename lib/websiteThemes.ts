export const WEBSITE_THEMES = [
 {id:"classic",name:"Classic",description:"Clear, familiar storefront for any rental business."},
 {id:"celebration",name:"Celebration",description:"Bold, welcoming design for party and inflatable rentals."},
 {id:"elegant",name:"Elegant Events",description:"Refined typography and generous spacing for weddings and upscale events."},
 {id:"modern",name:"Modern Rental",description:"Strong editorial hierarchy and polished equipment cards."},
] as const;
export type WebsiteTheme = typeof WEBSITE_THEMES[number]["id"];
export function normalizeWebsiteTheme(value:unknown):WebsiteTheme {
 return WEBSITE_THEMES.some(theme=>theme.id===value)?value as WebsiteTheme:"classic";
}
export const WEBSITE_THEME_STYLES = {
 classic:{hero:"py-16 px-4 text-center",heading:"text-3xl font-bold mb-4",subheading:"max-w-xl mx-auto mb-6 opacity-90",button:"inline-block text-white px-6 py-3 rounded font-medium",categories:"max-w-5xl mx-auto py-12 px-4",card:"border rounded p-4",grid:"grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6",cta:"bg-gray-900 text-white py-12 px-4 text-center"},
 celebration:{hero:"py-20 sm:py-28 px-6 text-center",heading:"mx-auto max-w-4xl text-4xl sm:text-6xl font-black tracking-tight mb-5",subheading:"max-w-2xl mx-auto mb-8 text-lg opacity-90",button:"inline-block text-white px-8 py-4 rounded-full font-black shadow-lg",categories:"max-w-6xl mx-auto py-16 px-5",card:"rounded-3xl border-2 border-slate-100 bg-white p-6 shadow-sm",grid:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5",cta:"bg-indigo-950 text-white py-20 px-6 text-center"},
 elegant:{hero:"py-24 sm:py-32 px-6 text-center",heading:"mx-auto max-w-4xl text-4xl sm:text-6xl font-serif font-normal tracking-tight mb-6",subheading:"max-w-xl mx-auto mb-9 text-base leading-relaxed opacity-90",button:"inline-block text-white px-8 py-4 rounded-sm font-medium tracking-wide",categories:"max-w-5xl mx-auto py-20 px-6",card:"border border-stone-200 bg-stone-50 p-6",grid:"grid grid-cols-1 sm:grid-cols-2 gap-8",cta:"bg-stone-900 text-white py-20 px-6 text-center"},
 modern:{hero:"py-20 sm:py-28 px-6 sm:px-12 text-left",heading:"max-w-4xl text-4xl sm:text-6xl font-black tracking-tight mb-5",subheading:"max-w-xl mb-8 text-lg leading-relaxed opacity-90",button:"inline-block text-white px-7 py-4 rounded-xl font-bold shadow-md",categories:"max-w-6xl mx-auto py-16 px-6",card:"rounded-2xl border border-slate-200 bg-white p-6 shadow-sm",grid:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5",cta:"bg-slate-950 text-white py-16 px-6 text-center"},
} as const;
