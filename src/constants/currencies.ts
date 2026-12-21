import { parseDeviceLocale } from '../utils/locale';

export type CurrencyCode = string;

export interface CurrencyOption {
  code: CurrencyCode;
  displayCode: string;
  symbol: string;
  flag: string;
  name: string;
  nameId: string;
  countries: string;
  spaceAfterSymbol: boolean;
  thousandSeparator: '.' | ',';
  decimalSeparator: '.' | ',';
  decimalDigits: 0 | 2 | 3;
  compactStyle: 'id' | 'intl';
}

export const DEFAULT_CURRENCY_CODE: CurrencyCode = 'IDR';

export const POPULAR_CURRENCY_CODES: readonly string[] = [
  'IDR',
  'USD',
  'SGD',
  'MYR',
  'EUR',
  'GBP',
  'JPY',
  'AUD',
  'CNY',
  'KRW',
  'THB',
  'PHP',
  'VND',
  'INR',
  'SAR',
];

type CurrencyTuple = [
  code: string,
  symbol: string,
  flag: string,
  name: string,
  nameId: string,
  countries: string,
  thousandSeparator?: '.' | ',',
  spaceAfterSymbol?: boolean,
  displayCode?: string,
];

const RAW_CURRENCIES: CurrencyTuple[] = [
  ['IDR', 'Rp', '🇮🇩', 'Indonesian Rupiah', 'Rupiah Indonesia', 'Indonesia', '.', true],
  ['USD', '$', '🇺🇸', 'US Dollar', 'Dolar Amerika Serikat', 'United States Amerika Serikat USA AS Ecuador El Salvador Panama Cambodia Kamboja Timor Leste Puerto Rico', ',', false],
  ['SGD', 'S$', '🇸🇬', 'Singapore Dollar', 'Dolar Singapura', 'Singapore Singapura', ',', false],
  ['MYR', 'RM', '🇲🇾', 'Malaysian Ringgit', 'Ringgit Malaysia', 'Malaysia', ',', true],
  ['EUR', '€', '🇪🇺', 'Euro', 'Euro', 'Europe Eropa Germany Jerman France Prancis Italy Italia Spain Spanyol Netherlands Belanda Belgium Belgia Austria Portugal Ireland Irlandia Finland Finlandia Greece Yunani Slovakia Slovenia Luxembourg Estonia Latvia Lithuania Malta Cyprus Siprus Croatia Kroasia', '.', false],
  ['GBP', '£', '🇬🇧', 'British Pound', 'Pound Sterling Inggris', 'United Kingdom Inggris UK Britania Britain England Scotland Wales Northern Ireland', ',', false],
  ['JPY', '¥', '🇯🇵', 'Japanese Yen', 'Yen Jepang', 'Japan Jepang', ',', false],
  ['AUD', 'A$', '🇦🇺', 'Australian Dollar', 'Dolar Australia', 'Australia Kiribati Nauru Tuvalu', ',', false],
  ['CNY', '¥', '🇨🇳', 'Chinese Yuan', 'Yuan Tiongkok', 'China Tiongkok Cina PRC', ',', false],
  ['KRW', '₩', '🇰🇷', 'South Korean Won', 'Won Korea Selatan', 'South Korea Korea Selatan', ',', false],
  ['THB', '฿', '🇹🇭', 'Thai Baht', 'Baht Thailand', 'Thailand Muangthai', ',', false],
  ['PHP', '₱', '🇵🇭', 'Philippine Peso', 'Peso Filipina', 'Philippines Filipina', ',', false],
  ['VND', '₫', '🇻🇳', 'Vietnamese Dong', 'Dong Vietnam', 'Vietnam', '.', false],
  ['INR', '₹', '🇮🇳', 'Indian Rupee', 'Rupee India', 'India', ',', false],
  ['SAR', 'SAR', '🇸🇦', 'Saudi Riyal', 'Riyal Arab Saudi', 'Saudi Arabia Arab Saudi', ',', true],
  ['AED', 'AED', '🇦🇪', 'UAE Dirham', 'Dirham Uni Emirat Arab', 'United Arab Emirates UAE Uni Emirat Arab Dubai Abu Dhabi', ',', true],
  ['AFN', '؋', '🇦🇫', 'Afghan Afghani', 'Afghani Afghanistan', 'Afghanistan Afganistan', ',', false],
  ['ALL', 'L', '🇦🇱', 'Albanian Lek', 'Lek Albania', 'Albania', ',', true],
  ['AMD', '֏', '🇦🇲', 'Armenian Dram', 'Dram Armenia', 'Armenia', ',', false],
  ['ANG', 'ƒ', '🇨🇼', 'Netherlands Antillean Guilder', 'Guilder Antillen Belanda', 'Curacao Sint Maarten', ',', true],
  ['AOA', 'Kz', '🇦🇴', 'Angolan Kwanza', 'Kwanza Angola', 'Angola', '.', true],
  ['ARS', '$', '🇦🇷', 'Argentine Peso', 'Peso Argentina', 'Argentina', '.', false],
  ['AWG', 'ƒ', '🇦🇼', 'Aruban Florin', 'Florin Aruba', 'Aruba', ',', true],
  ['AZN', '₼', '🇦🇿', 'Azerbaijani Manat', 'Manat Azerbaijan', 'Azerbaijan', '.', false],
  ['BAM', 'KM', '🇧🇦', 'Bosnia-Herzegovina Mark', 'Mark Bosnia Herzegovina', 'Bosnia and Herzegovina', '.', true],
  ['BBD', 'Bds$', '🇧🇧', 'Barbadian Dollar', 'Dolar Barbados', 'Barbados', ',', false],
  ['BDT', '৳', '🇧🇩', 'Bangladeshi Taka', 'Taka Bangladesh', 'Bangladesh', ',', false],
  ['BGN', 'лв', '🇧🇬', 'Bulgarian Lev', 'Lev Bulgaria', 'Bulgaria', '.', true],
  ['BHD', 'BD', '🇧🇭', 'Bahraini Dinar', 'Dinar Bahrain', 'Bahrain', ',', true],
  ['BIF', 'FBu', '🇧🇮', 'Burundian Franc', 'Franc Burundi', 'Burundi', ',', true],
  ['BMD', 'BD$', '🇧🇲', 'Bermudian Dollar', 'Dolar Bermuda', 'Bermuda', ',', false],
  ['BND', 'B$', '🇧🇳', 'Brunei Dollar', 'Dolar Brunei', 'Brunei Darussalam', ',', false],
  ['BOB', 'Bs', '🇧🇴', 'Bolivian Boliviano', 'Boliviano Bolivia', 'Bolivia', '.', true],
  ['BRL', 'R$', '🇧🇷', 'Brazilian Real', 'Real Brasil', 'Brazil Brasil', '.', false],
  ['BSD', 'B$', '🇧🇸', 'Bahamian Dollar', 'Dolar Bahama', 'Bahamas', ',', false],
  ['BTN', 'Nu.', '🇧🇹', 'Bhutanese Ngultrum', 'Ngultrum Bhutan', 'Bhutan', ',', true],
  ['BWP', 'P', '🇧🇼', 'Botswana Pula', 'Pula Botswana', 'Botswana', ',', true],
  ['BYN', 'Br', '🇧🇾', 'Belarusian Ruble', 'Rubel Belarus', 'Belarus', '.', true],
  ['BZD', 'BZ$', '🇧🇿', 'Belize Dollar', 'Dolar Belize', 'Belize', ',', false],
  ['CAD', 'CA$', '🇨🇦', 'Canadian Dollar', 'Dolar Kanada', 'Canada Kanada', ',', false],
  ['CDF', 'FC', '🇨🇩', 'Congolese Franc', 'Franc Kongo', 'DR Congo Kongo Demokratik', ',', true],
  ['CHF', 'CHF', '🇨🇭', 'Swiss Franc', 'Franc Swiss', 'Switzerland Swiss Liechtenstein', '.', true],
  ['CLP', '$', '🇨🇱', 'Chilean Peso', 'Peso Chili', 'Chile Chili', '.', false],
  ['COP', '$', '🇨🇴', 'Colombian Peso', 'Peso Kolombia', 'Colombia Kolombia', '.', false],
  ['CRC', '₡', '🇨🇷', 'Costa Rican Colón', 'Colon Kosta Rika', 'Costa Rica Kosta Rika', '.', false],
  ['CUP', '$', '🇨🇺', 'Cuban Peso', 'Peso Kuba', 'Cuba Kuba', ',', false],
  ['CVE', 'Esc', '🇨🇻', 'Cape Verdean Escudo', 'Escudo Tanjung Verde', 'Cape Verde Cabo Verde Tanjung Verde', '.', true],
  ['CZK', 'Kč', '🇨🇿', 'Czech Koruna', 'Koruna Ceko', 'Czechia Czech Republic Republik Ceko', '.', true],
  ['DJF', 'Fdj', '🇩🇯', 'Djiboutian Franc', 'Franc Djibouti', 'Djibouti Jibuti', ',', true],
  ['DKK', 'kr', '🇩🇰', 'Danish Krone', 'Krone Denmark', 'Denmark Greenland Faroe Islands', '.', true],
  ['DOP', 'RD$', '🇩🇴', 'Dominican Peso', 'Peso Dominika', 'Dominican Republic Republik Dominika', ',', false],
  ['DZD', 'DA', '🇩🇿', 'Algerian Dinar', 'Dinar Aljazair', 'Algeria Aljazair', ',', true],
  ['EGP', 'E£', '🇪🇬', 'Egyptian Pound', 'Pound Mesir', 'Egypt Mesir', ',', false],
  ['ERN', 'Nfk', '🇪🇷', 'Eritrean Nakfa', 'Nakfa Eritrea', 'Eritrea', ',', true],
  ['ETB', 'Br', '🇪🇹', 'Ethiopian Birr', 'Birr Etiopia', 'Ethiopia Etiopia', ',', true],
  ['FJD', 'FJ$', '🇫🇯', 'Fijian Dollar', 'Dolar Fiji', 'Fiji', ',', false],
  ['FKP', '£', '🇫🇰', 'Falkland Islands Pound', 'Pound Kepulauan Falkland', 'Falkland Islands', ',', false],
  ['GEL', '₾', '🇬🇪', 'Georgian Lari', 'Lari Georgia', 'Georgia', '.', false],
  ['GHS', 'GH₵', '🇬🇭', 'Ghanaian Cedi', 'Cedi Ghana', 'Ghana', ',', false],
  ['GIP', '£', '🇬🇮', 'Gibraltar Pound', 'Pound Gibraltar', 'Gibraltar', ',', false],
  ['GMD', 'D', '🇬🇲', 'Gambian Dalasi', 'Dalasi Gambia', 'Gambia', ',', true],
  ['GNF', 'FG', '🇬🇳', 'Guinean Franc', 'Franc Guinea', 'Guinea', ',', true],
  ['GTQ', 'Q', '🇬🇹', 'Guatemalan Quetzal', 'Quetzal Guatemala', 'Guatemala', ',', true],
  ['GYD', 'G$', '🇬🇾', 'Guyanese Dollar', 'Dolar Guyana', 'Guyana', ',', false],
  ['HKD', 'HK$', '🇭🇰', 'Hong Kong Dollar', 'Dolar Hong Kong', 'Hong Kong', ',', false],
  ['HNL', 'L', '🇭🇳', 'Honduran Lempira', 'Lempira Honduras', 'Honduras', ',', true],
  ['HTG', 'G', '🇭🇹', 'Haitian Gourde', 'Gourde Haiti', 'Haiti', ',', true],
  ['HUF', 'Ft', '🇭🇺', 'Hungarian Forint', 'Forint Hungaria', 'Hungary Hungaria', '.', true],
  ['ILS', '₪', '🇮🇱', 'Israeli New Shekel', 'Shekel Israel', 'Israel', ',', false],
  ['PS_ILS', '₪', '🇵🇸', 'Palestine — Shekel (ILS)', 'Palestina — Shekel (ILS)', 'Palestine Palestina Gaza West Bank Tepi Barat Yerusalem', ',', false, 'ILS'],
  ['PS_JOD', 'JD', '🇵🇸', 'Palestine — Jordanian Dinar (JOD)', 'Palestina — Dinar (JOD)', 'Palestine Palestina Gaza West Bank Tepi Barat', ',', true, 'JOD'],
  ['IQD', 'IQD', '🇮🇶', 'Iraqi Dinar', 'Dinar Irak', 'Iraq Irak', ',', true],
  ['IRR', 'IRR', '🇮🇷', 'Iranian Rial', 'Rial Iran', 'Iran', ',', true],
  ['ISK', 'kr', '🇮🇸', 'Icelandic Króna', 'Krona Islandia', 'Iceland Islandia', '.', true],
  ['JMD', 'J$', '🇯🇲', 'Jamaican Dollar', 'Dolar Jamaika', 'Jamaica Jamaika', ',', false],
  ['JOD', 'JD', '🇯🇴', 'Jordanian Dinar', 'Dinar Yordania', 'Jordan Yordania', ',', true],
  ['KES', 'KSh', '🇰🇪', 'Kenyan Shilling', 'Shilling Kenya', 'Kenya', ',', true],
  ['KGS', 'с', '🇰🇬', 'Kyrgyzstani Som', 'Som Kirgizstan', 'Kyrgyzstan Kirgizstan', ',', true],
  ['KHR', '៛', '🇰🇭', 'Cambodian Riel', 'Riel Kamboja', 'Cambodia Kamboja', ',', false],
  ['KMF', 'CF', '🇰🇲', 'Comorian Franc', 'Franc Komoro', 'Comoros Komoro', ',', true],
  ['KPW', '₩', '🇰🇵', 'North Korean Won', 'Won Korea Utara', 'North Korea Korea Utara', ',', false],
  ['KWD', 'KD', '🇰🇼', 'Kuwaiti Dinar', 'Dinar Kuwait', 'Kuwait', ',', true],
  ['KYD', 'CI$', '🇰🇾', 'Cayman Islands Dollar', 'Dolar Kepulauan Cayman', 'Cayman Islands', ',', false],
  ['KZT', '₸', '🇰🇿', 'Kazakhstani Tenge', 'Tenge Kazakhstan', 'Kazakhstan', '.', false],
  ['LAK', '₭', '🇱🇦', 'Lao Kip', 'Kip Laos', 'Laos', '.', false],
  ['LBP', 'LBP', '🇱🇧', 'Lebanese Pound', 'Pound Lebanon', 'Lebanon', ',', true],
  ['LKR', 'Rs', '🇱🇰', 'Sri Lankan Rupee', 'Rupee Sri Lanka', 'Sri Lanka Srilanka', ',', true],
  ['LRD', 'L$', '🇱🇷', 'Liberian Dollar', 'Dolar Liberia', 'Liberia', ',', false],
  ['LSL', 'L', '🇱🇸', 'Lesotho Loti', 'Loti Lesotho', 'Lesotho', ',', true],
  ['LYD', 'LD', '🇱🇾', 'Libyan Dinar', 'Dinar Libya', 'Libya Libia', ',', true],
  ['MAD', 'MAD', '🇲🇦', 'Moroccan Dirham', 'Dirham Maroko', 'Morocco Maroko', '.', true],
  ['MDL', 'L', '🇲🇩', 'Moldovan Leu', 'Leu Moldova', 'Moldova', ',', true],
  ['MGA', 'Ar', '🇲🇬', 'Malagasy Ariary', 'Ariary Madagaskar', 'Madagascar Madagaskar', ',', true],
  ['MKD', 'ден', '🇲🇰', 'Macedonian Denar', 'Denar Makedonia Utara', 'North Macedonia Makedonia', '.', true],
  ['MMK', 'K', '🇲🇲', 'Myanmar Kyat', 'Kyat Myanmar', 'Myanmar Burma', ',', true],
  ['MNT', '₮', '🇲🇳', 'Mongolian Tögrög', 'Tugrik Mongolia', 'Mongolia', ',', false],
  ['MOP', 'MOP$', '🇲🇴', 'Macanese Pataca', 'Pataca Makau', 'Macau Macao Makau', ',', false],
  ['MRU', 'UM', '🇲🇷', 'Mauritanian Ouguiya', 'Ouguiya Mauritania', 'Mauritania', ',', true],
  ['MUR', 'Rs', '🇲🇺', 'Mauritian Rupee', 'Rupee Mauritius', 'Mauritius', ',', true],
  ['MVR', 'Rf', '🇲🇻', 'Maldivian Rufiyaa', 'Rufiyaa Maladewa', 'Maldives Maladewa', ',', true],
  ['MWK', 'MK', '🇲🇼', 'Malawian Kwacha', 'Kwacha Malawi', 'Malawi', ',', true],
  ['MXN', 'Mex$', '🇲🇽', 'Mexican Peso', 'Peso Meksiko', 'Mexico Meksiko', ',', false],
  ['MZN', 'MT', '🇲🇿', 'Mozambican Metical', 'Metical Mozambik', 'Mozambique Mozambik', '.', true],
  ['NAD', 'N$', '🇳🇦', 'Namibian Dollar', 'Dolar Namibia', 'Namibia', ',', false],
  ['NGN', '₦', '🇳🇬', 'Nigerian Naira', 'Naira Nigeria', 'Nigeria', ',', false],
  ['NIO', 'C$', '🇳🇮', 'Nicaraguan Córdoba', 'Cordoba Nikaragua', 'Nicaragua Nikaragua', ',', false],
  ['NOK', 'kr', '🇳🇴', 'Norwegian Krone', 'Krone Norwegia', 'Norway Norwegia', '.', true],
  ['NPR', 'Rs', '🇳🇵', 'Nepalese Rupee', 'Rupee Nepal', 'Nepal', ',', true],
  ['NZD', 'NZ$', '🇳🇿', 'New Zealand Dollar', 'Dolar Selandia Baru', 'New Zealand Selandia Baru Cook Islands Niue', ',', false],
  ['OMR', 'OMR', '🇴🇲', 'Omani Rial', 'Rial Oman', 'Oman', ',', true],
  ['PAB', 'B/.', '🇵🇦', 'Panamanian Balboa', 'Balboa Panama', 'Panama', ',', true],
  ['PEN', 'S/', '🇵🇪', 'Peruvian Sol', 'Sol Peru', 'Peru', ',', true],
  ['PGK', 'K', '🇵🇬', 'Papua New Guinean Kina', 'Kina Papua Nugini', 'Papua New Guinea Papua Nugini', ',', true],
  ['PKR', 'Rs', '🇵🇰', 'Pakistani Rupee', 'Rupee Pakistan', 'Pakistan', ',', true],
  ['PLN', 'zł', '🇵🇱', 'Polish Złoty', 'Zloty Polandia', 'Poland Polandia', '.', true],
  ['PYG', '₲', '🇵🇾', 'Paraguayan Guaraní', 'Guarani Paraguay', 'Paraguay', '.', false],
  ['QAR', 'QR', '🇶🇦', 'Qatari Riyal', 'Riyal Qatar', 'Qatar', ',', true],
  ['RON', 'lei', '🇷🇴', 'Romanian Leu', 'Leu Rumania', 'Romania Rumania', '.', true],
  ['RSD', 'din', '🇷🇸', 'Serbian Dinar', 'Dinar Serbia', 'Serbia', '.', true],
  ['RUB', '₽', '🇷🇺', 'Russian Ruble', 'Rubel Rusia', 'Russia Rusia', '.', false],
  ['RWF', 'RF', '🇷🇼', 'Rwandan Franc', 'Franc Rwanda', 'Rwanda', ',', true],
  ['SBD', 'SI$', '🇸🇧', 'Solomon Islands Dollar', 'Dolar Kepulauan Solomon', 'Solomon Islands Kepulauan Solomon', ',', false],
  ['SCR', 'SR', '🇸🇨', 'Seychellois Rupee', 'Rupee Seychelles', 'Seychelles', ',', true],
  ['SDG', 'SDG', '🇸🇩', 'Sudanese Pound', 'Pound Sudan', 'Sudan', ',', true],
  ['SEK', 'kr', '🇸🇪', 'Swedish Krona', 'Krona Swedia', 'Sweden Swedia', '.', true],
  ['SHP', '£', '🇸🇭', 'Saint Helena Pound', 'Pound Saint Helena', 'Saint Helena', ',', false],
  ['SLE', 'Le', '🇸🇱', 'Sierra Leonean Leone', 'Leone Sierra Leone', 'Sierra Leone', ',', true],
  ['SOS', 'Sh', '🇸🇴', 'Somali Shilling', 'Shilling Somalia', 'Somalia', ',', true],
  ['SRD', 'Sr$', '🇸🇷', 'Surinamese Dollar', 'Dolar Suriname', 'Suriname', ',', false],
  ['SSP', 'SSP', '🇸🇸', 'South Sudanese Pound', 'Pound Sudan Selatan', 'South Sudan Sudan Selatan', ',', true],
  ['STN', 'Db', '🇸🇹', 'São Tomé & Príncipe Dobra', 'Dobra Sao Tome dan Principe', 'Sao Tome and Principe', ',', true],
  ['SYP', '£S', '🇸🇾', 'Syrian Pound', 'Pound Suriah', 'Syria Suriah', ',', true],
  ['SZL', 'E', '🇸🇿', 'Swazi Lilangeni', 'Lilangeni Eswatini', 'Eswatini Swaziland', ',', true],
  ['TJS', 'SM', '🇹🇯', 'Tajikistani Somoni', 'Somoni Tajikistan', 'Tajikistan', ',', true],
  ['TMT', 'T', '🇹🇲', 'Turkmenistani Manat', 'Manat Turkmenistan', 'Turkmenistan', ',', true],
  ['TND', 'DT', '🇹🇳', 'Tunisian Dinar', 'Dinar Tunisia', 'Tunisia', '.', true],
  ['TOP', 'T$', '🇹🇴', 'Tongan Paʻanga', 'Paanga Tonga', 'Tonga', ',', false],
  ['TRY', '₺', '🇹🇷', 'Turkish Lira', 'Lira Turki', 'Turkey Turkiye Turki', '.', false],
  ['TTD', 'TT$', '🇹🇹', 'Trinidad & Tobago Dollar', 'Dolar Trinidad dan Tobago', 'Trinidad and Tobago', ',', false],
  ['TWD', 'NT$', '🇹🇼', 'New Taiwan Dollar', 'Dolar Taiwan', 'Taiwan', ',', false],
  ['TZS', 'TSh', '🇹🇿', 'Tanzanian Shilling', 'Shilling Tanzania', 'Tanzania', ',', true],
  ['UAH', '₴', '🇺🇦', 'Ukrainian Hryvnia', 'Hryvnia Ukraina', 'Ukraine Ukraina', '.', false],
  ['UGX', 'USh', '🇺🇬', 'Ugandan Shilling', 'Shilling Uganda', 'Uganda', ',', true],
  ['UYU', '$U', '🇺🇾', 'Uruguayan Peso', 'Peso Uruguay', 'Uruguay', '.', true],
  ['UZS', 'soʻm', '🇺🇿', 'Uzbekistani Som', 'Som Uzbekistan', 'Uzbekistan', '.', true],
  ['VES', 'Bs.S', '🇻🇪', 'Venezuelan Bolívar', 'Bolivar Venezuela', 'Venezuela', '.', true],
  ['VUV', 'VT', '🇻🇺', 'Vanuatu Vatu', 'Vatu Vanuatu', 'Vanuatu', ',', true],
  ['WST', 'WS$', '🇼🇸', 'Samoan Tālā', 'Tala Samoa', 'Samoa', ',', false],
  ['XAF', 'FCFA', '🇨🇲', 'Central African CFA Franc', 'Franc CFA Afrika Tengah', 'Cameroon Kamerun Chad Congo Gabon Equatorial Guinea Central African Republic', '.', true],
  ['XCD', 'EC$', '🇦🇬', 'East Caribbean Dollar', 'Dolar Karibia Timur', 'Antigua Barbuda Dominica Grenada Saint Kitts Lucia Vincent', ',', false],
  ['XOF', 'CFA', '🇸🇳', 'West African CFA Franc', 'Franc CFA Afrika Barat', 'Senegal Ivory Coast Pantai Gading Mali Burkina Faso Benin Togo Niger Guinea-Bissau', '.', true],
  ['XPF', '₣', '🇵🇫', 'CFP Franc', 'Franc CFP Polinesia', 'French Polynesia New Caledonia Wallis and Futuna', '.', false],
  ['YER', 'YR', '🇾🇪', 'Yemeni Rial', 'Rial Yaman', 'Yemen Yaman', ',', true],
  ['ZAR', 'R', '🇿🇦', 'South African Rand', 'Rand Afrika Selatan', 'South Africa Afrika Selatan Namibia Lesotho Eswatini', '.', true],
  ['ZMW', 'ZK', '🇿🇲', 'Zambian Kwacha', 'Kwacha Zambia', 'Zambia', ',', true],
  ['ZWG', 'ZiG', '🇿🇼', 'Zimbabwe Gold', 'Zimbabwe Gold', 'Zimbabwe', ',', true],
];

const ZERO_DECIMAL_CURRENCIES = new Set<string>([
  'IDR',
  'JPY',
  'KRW',
  'KPW',
  'VND',
  'CLP',
  'PYG',
  'ISK',
  'HUF',
  'UGX',
  'RWF',
  'BIF',
  'DJF',
  'GNF',
  'KMF',
  'MGA',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
  'IQD',
  'IRR',
  'LBP',
  'LAK',
  'KHR',
  'MMK',
  'COP',
]);

const THREE_DECIMAL_CURRENCIES = new Set<string>([
  'BHD',
  'JOD',
  'PS_JOD',
  'KWD',
  'LYD',
  'OMR',
  'TND',
]);

export const CURRENCY_OPTIONS: CurrencyOption[] = RAW_CURRENCIES.map(
  ([
    code,
    symbol,
    flag,
    name,
    nameId,
    countries,
    thousandSeparator,
    spaceAfterSymbol,
    displayCode,
  ]) => {
    const resolvedThousand = thousandSeparator ?? ',';
    const decimalDigits: 0 | 2 | 3 = ZERO_DECIMAL_CURRENCIES.has(code)
      ? 0
      : THREE_DECIMAL_CURRENCIES.has(code)
        ? 3
        : 2;
    return {
      code,
      displayCode: displayCode ?? code,
      symbol,
      flag,
      name,
      nameId,
      countries,
      thousandSeparator: resolvedThousand,
      decimalSeparator: resolvedThousand === '.' ? ',' : '.',
      decimalDigits,
      spaceAfterSymbol: spaceAfterSymbol ?? /[A-Za-z]$/.test(symbol),
      compactStyle: code === 'IDR' ? 'id' : 'intl',
    };
  },
);

/** Round monetary value cleanly to the given number of decimal places (avoiding IEEE-754 float drift). */
export function roundToDecimals(value: number, decimalDigits: number): number {
  if (!Number.isFinite(value)) return 0;
  if (decimalDigits <= 0) {
    const rounded = Math.round(value);
    return Object.is(rounded, -0) ? 0 : rounded;
  }
  const factor = 10 ** decimalDigits;
  const rounded = Math.round((value + (value < 0 ? -Number.EPSILON : Number.EPSILON)) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Round monetary value cleanly to the active currency precision (at least 2 decimals to prevent float drift). */
export function roundCents(value: number): number {
  const digits = getActiveCurrency().decimalDigits > 2 ? getActiveCurrency().decimalDigits : 2;
  return roundToDecimals(value, digits);
}

/** Round monetary value according to active or specified currency decimal precision. */
export function roundCurrencyAmount(amount: number, currency?: CurrencyOption): number {
  const opt = currency ?? getActiveCurrency();
  return roundToDecimals(amount, opt.decimalDigits);
}

const CURRENCY_MAP = new Map<CurrencyCode, CurrencyOption>(
  CURRENCY_OPTIONS.map((opt) => [opt.code, opt]),
);

const LEGACY_CURRENCY_ALIAS: Record<string, CurrencyCode> = {
  SLL: 'SLE',
  ZWL: 'ZWG',
};

export function isValidCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && CURRENCY_MAP.has(value.toUpperCase());
}

export function normalizeSavedCurrency(rawCode: unknown): CurrencyCode | null {
  if (typeof rawCode !== 'string') return null;
  const upper = rawCode.trim().toUpperCase();
  if (CURRENCY_MAP.has(upper)) return upper;
  if (upper in LEGACY_CURRENCY_ALIAS) return LEGACY_CURRENCY_ALIAS[upper];
  return null;
}

export function getCurrencyOption(code?: CurrencyCode | null): CurrencyOption {
  if (code) {
    const normalized = normalizeSavedCurrency(code);
    if (normalized && CURRENCY_MAP.has(normalized)) {
      return CURRENCY_MAP.get(normalized)!;
    }
  }
  return CURRENCY_MAP.get(DEFAULT_CURRENCY_CODE)!;
}

const REGION_CURRENCY_MAP: Record<string, CurrencyCode> = {
  AE: 'AED',
  AF: 'AFN',
  AG: 'XCD',
  AL: 'ALL',
  AM: 'AMD',
  AO: 'AOA',
  AR: 'ARS',
  AT: 'EUR',
  AU: 'AUD',
  AW: 'AWG',
  AZ: 'AZN',
  BA: 'BAM',
  BB: 'BBD',
  BD: 'BDT',
  BE: 'EUR',
  BF: 'XOF',
  BG: 'BGN',
  BH: 'BHD',
  BI: 'BIF',
  BJ: 'XOF',
  BM: 'BMD',
  BN: 'BND',
  BO: 'BOB',
  BR: 'BRL',
  BS: 'BSD',
  BT: 'BTN',
  BW: 'BWP',
  BY: 'BYN',
  BZ: 'BZD',
  CA: 'CAD',
  CD: 'CDF',
  CF: 'XAF',
  CG: 'XAF',
  CH: 'CHF',
  CI: 'XOF',
  CL: 'CLP',
  CM: 'XAF',
  CN: 'CNY',
  CO: 'COP',
  CR: 'CRC',
  CU: 'CUP',
  CV: 'CVE',
  CW: 'ANG',
  CY: 'EUR',
  CZ: 'CZK',
  DE: 'EUR',
  DJ: 'DJF',
  DK: 'DKK',
  DM: 'XCD',
  DO: 'DOP',
  DZ: 'DZD',
  EC: 'USD',
  EE: 'EUR',
  EG: 'EGP',
  ER: 'ERN',
  ES: 'EUR',
  ET: 'ETB',
  FI: 'EUR',
  FJ: 'FJD',
  FK: 'FKP',
  FR: 'EUR',
  GA: 'XAF',
  GB: 'GBP',
  GD: 'XCD',
  GE: 'GEL',
  GH: 'GHS',
  GI: 'GIP',
  GM: 'GMD',
  GN: 'GNF',
  GQ: 'XAF',
  GR: 'EUR',
  GT: 'GTQ',
  GW: 'XOF',
  GY: 'GYD',
  HK: 'HKD',
  HN: 'HNL',
  HR: 'EUR',
  HT: 'HTG',
  HU: 'HUF',
  ID: 'IDR',
  IE: 'EUR',
  IL: 'ILS',
  IN: 'INR',
  IQ: 'IQD',
  IR: 'IRR',
  IS: 'ISK',
  IT: 'EUR',
  JM: 'JMD',
  JO: 'JOD',
  JP: 'JPY',
  KE: 'KES',
  KG: 'KGS',
  KH: 'KHR',
  KM: 'KMF',
  KN: 'XCD',
  KP: 'KPW',
  KR: 'KRW',
  KW: 'KWD',
  KY: 'KYD',
  KZ: 'KZT',
  LA: 'LAK',
  LB: 'LBP',
  LC: 'XCD',
  LI: 'CHF',
  LK: 'LKR',
  LR: 'LRD',
  LS: 'LSL',
  LT: 'EUR',
  LU: 'EUR',
  LV: 'EUR',
  LY: 'LYD',
  MA: 'MAD',
  MD: 'MDL',
  MG: 'MGA',
  MK: 'MKD',
  ML: 'XOF',
  MM: 'MMK',
  MN: 'MNT',
  MO: 'MOP',
  MR: 'MRU',
  MT: 'EUR',
  MU: 'MUR',
  MV: 'MVR',
  MW: 'MWK',
  MX: 'MXN',
  MY: 'MYR',
  MZ: 'MZN',
  NA: 'NAD',
  NC: 'XPF',
  NE: 'XOF',
  NG: 'NGN',
  NI: 'NIO',
  NL: 'EUR',
  NO: 'NOK',
  NP: 'NPR',
  NZ: 'NZD',
  OM: 'OMR',
  PA: 'PAB',
  PE: 'PEN',
  PF: 'XPF',
  PG: 'PGK',
  PH: 'PHP',
  PK: 'PKR',
  PL: 'PLN',
  PR: 'USD',
  PS: 'PS_ILS',
  PT: 'EUR',
  PY: 'PYG',
  QA: 'QAR',
  RO: 'RON',
  RS: 'RSD',
  RU: 'RUB',
  RW: 'RWF',
  SA: 'SAR',
  SB: 'SBD',
  SC: 'SCR',
  SD: 'SDG',
  SE: 'SEK',
  SG: 'SGD',
  SH: 'SHP',
  SI: 'EUR',
  SK: 'EUR',
  SL: 'SLE',
  SN: 'XOF',
  SO: 'SOS',
  SR: 'SRD',
  SS: 'SSP',
  ST: 'STN',
  SV: 'USD',
  SX: 'ANG',
  SY: 'SYP',
  SZ: 'SZL',
  TD: 'XAF',
  TG: 'XOF',
  TH: 'THB',
  TJ: 'TJS',
  TL: 'USD',
  TM: 'TMT',
  TN: 'TND',
  TO: 'TOP',
  TR: 'TRY',
  TT: 'TTD',
  TW: 'TWD',
  TZ: 'TZS',
  UA: 'UAH',
  UG: 'UGX',
  US: 'USD',
  UY: 'UYU',
  UZ: 'UZS',
  VC: 'XCD',
  VE: 'VES',
  VN: 'VND',
  VU: 'VUV',
  WS: 'WST',
  YE: 'YER',
  ZA: 'ZAR',
  ZM: 'ZMW',
  ZW: 'ZWG',
};

const LANGUAGE_CURRENCY_FALLBACK: Record<string, CurrencyCode> = {
  id: 'IDR',
  in: 'IDR',
  ms: 'MYR',
  ja: 'JPY',
  ko: 'KRW',
  th: 'THB',
  vi: 'VND',
  tl: 'PHP',
  fil: 'PHP',
  hi: 'INR',
  ar: 'SAR',
  zh: 'CNY',
  ru: 'RUB',
  tr: 'TRY',
  uk: 'UAH',
  pl: 'PLN',
  cs: 'CZK',
  hu: 'HUF',
  ro: 'RON',
  sv: 'SEK',
  da: 'DKK',
  nb: 'NOK',
  nn: 'NOK',
};

/**
 * Detect initial currency from the device locale on first launch.
 * Maps country region or primary language to its national currency, falling back to `USD`.
 */
export function detectDeviceCurrency(): CurrencyCode {
  const { languageCode, regionCode } = parseDeviceLocale();
  if (!languageCode && !regionCode) {
    return DEFAULT_CURRENCY_CODE;
  }
  if (regionCode && REGION_CURRENCY_MAP[regionCode]) {
    return REGION_CURRENCY_MAP[regionCode];
  }
  if (languageCode && LANGUAGE_CURRENCY_FALLBACK[languageCode]) {
    return LANGUAGE_CURRENCY_FALLBACK[languageCode];
  }
  return 'USD';
}

let activeCurrencyCode: CurrencyCode = detectDeviceCurrency();

export function getActiveCurrencyCode(): CurrencyCode {
  return activeCurrencyCode;
}

export function getActiveCurrency(): CurrencyOption {
  return getCurrencyOption(activeCurrencyCode);
}

export function setActiveCurrencyCode(code: CurrencyCode): void {
  const normalized = normalizeSavedCurrency(code);
  activeCurrencyCode = normalized ?? DEFAULT_CURRENCY_CODE;
}
