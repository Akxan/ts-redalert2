import React from "react";
import { Option } from "@/gui/component/Option";
import { Select } from "@/gui/component/Select";
import { languages, type Locale } from "@/language/languages";
interface LanguageSelectProps {
    strings: {
        locale: string;
        get(key: string): string;
    };
    /** During a match the page cannot start anew. */
    disabled?: boolean;
    onSelect: (locale: Locale) => void;
}
/** The same words in every language: whoever cannot read the present one has to find it as well. */
export const LANGUAGE_LABEL = "语言 / Language / Idioma";
export const LanguageSelect: React.FC<LanguageSelectProps> = ({ strings, disabled, onSelect }) => (<div className="item language-item" data-r-tooltip={strings.get(disabled ? "STT:LanguageInMatch" : "STT:Language")}>
    <span className="label">{LANGUAGE_LABEL}</span>
    <Select disabled={disabled} initialValue={strings.locale} onSelect={(value) => value !== strings.locale && onSelect(value as Locale)}>
      {languages.map(({ locale, name }) => <Option key={locale} value={locale} label={name}/>)}
    </Select>
  </div>);
