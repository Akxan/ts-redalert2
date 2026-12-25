import React from 'react';
import { languages, type Locale } from '@/language/languages';
import { Icon, Select } from './parts';
/** The same words in every language: whoever cannot read the present one has to find it as well. */
export const LANGUAGE_LABEL = '语言 / Language / Idioma';
export interface LanguageChoiceProps {
    value: string;
    /** That the page starts anew. */
    hint: string;
    onChange(locale: Locale): void;
}
/** The languages of the game, each named in itself. */
export const LanguageChoice: React.FC<LanguageChoiceProps> = ({ value, hint, onChange }) => (<Select className="home-language" label={LANGUAGE_LABEL} hint={hint} value={value} options={languages.map(({ locale, name }) => ({ value: locale as string, text: name, mark: <Icon name="globe"/> }))} onChange={(locale) => locale !== value && onChange(locale as Locale)}/>);
