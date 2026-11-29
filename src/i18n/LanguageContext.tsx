import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Language = 'en' | 'rw' | 'fr';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  languageLabel: string;
  navHome: string;
  navNews: string;
  navAbout: string;
  navContact: string;
  navPrivacy: string;
  navTerms: string;
  footerStandard: string;
}

export const translations: Record<Language, Translations> = {
  en: {
    appTitle: 'ISEZERANO ONLINE',
    appSubtitle: 'News & Information Portal',
    languageLabel: 'Language / Ururimi / Langue',
    navHome: 'Home',
    navNews: 'All News',
    navAbout: 'About Us',
    navContact: 'Contact Us',
    navPrivacy: 'Privacy Policy',
    navTerms: 'Terms & Conditions',
    footerStandard: 'ISEZERANO ONLINE — Independent News & Information Portal.'
  },
  rw: {
    appTitle: 'ISEZERANO ONLINE',
    appSubtitle: 'Urubuga rw’Amakuru',
    languageLabel: 'Ururimi / Language / Langue',
    navHome: 'Ahabanza',
    navNews: 'Amakuru Yose',
    navAbout: 'Ibyerekeye Twebwe',
    navContact: 'Twandikire',
    navPrivacy: 'Ubuzima Bwite',
    navTerms: 'Amategeko n’Amabwiriza',
    footerStandard: 'ISEZERANO ONLINE — Urubuga rwigenga rw’Amakuru n’Ubusesenguzi.'
  },
  fr: {
    appTitle: 'ISEZERANO ONLINE',
    appSubtitle: 'Portail d’Actualités',
    languageLabel: 'Langue / Language / Ururimi',
    navHome: 'Accueil',
    navNews: 'Toutes les Actualités',
    navAbout: 'À Propos',
    navContact: 'Contactez-nous',
    navPrivacy: 'Confidentialité',
    navTerms: 'Conditions Générales',
    footerStandard: 'ISEZERANO ONLINE — Portail Indépendant d’Actualités et d’Information.'
  }
};

interface LanguageContextProps {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
}

const LANGUAGE_STORAGE_KEY = 'isezerano_news_lang';

const LanguageContext = createContext<LanguageContextProps | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'en' || saved === 'rw' || saved === 'fr') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  };

  const t = translations[language] || translations.en;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextProps => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
