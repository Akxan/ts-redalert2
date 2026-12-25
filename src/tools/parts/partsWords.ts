/** Sample words of the page with all parts: Chinese, English, and Spanish as the widest of the languages. */
export type Texts = readonly [string, string, string];
export type Say = (...texts: Texts) => string;
export type Width = 'zh' | 'en' | 'es';
export const WIDTHS: { id: Width; label: string }[] = [{ id: 'zh', label: '中文' }, { id: 'en', label: 'English' }, { id: 'es', label: 'Español' }];
export const SHEETS: { id: string; name: Texts }[] = [
    { id: 'controls', name: ['按钮和开关', 'Controls', 'Controles'] },
    { id: 'options', name: ['选项', 'Options', 'Opciones'] },
    { id: 'lists', name: ['列表', 'Lists', 'Listas'] },
    { id: 'match', name: ['对局', 'Match', 'Partida'] },
    { id: 'questions', name: ['问题', 'Questions', 'Preguntas'] },
    { id: 'score', name: ['成绩', 'Score', 'Resultado'] },
    { id: 'icons', name: ['图标', 'Pictures', 'Dibujos'] },
];
export const NATIONS: { id: string; name: Texts; weapon?: Texts }[] = [
    { id: 'Random', name: ['随机（???）', 'Random (???)', 'Al azar (???)'] },
    { id: 'Americans', name: ['美国', 'America', 'Estados Unidos'], weapon: ['伞兵', 'Paratroopers', 'Paracaidistas'] },
    { id: 'Alliance', name: ['韩国', 'Korea', 'Corea'], weapon: ['黑鹰战机', 'Black Eagle', 'Águila Negra'] },
    { id: 'French', name: ['法国', 'France', 'Francia'], weapon: ['巨炮', 'Grand Cannon', 'Gran Cañón'] },
    { id: 'Germans', name: ['德国', 'Germany', 'Alemania'], weapon: ['坦克杀手', 'Tank Destroyer', 'Destructor de tanques'] },
    { id: 'British', name: ['英国', 'Great Britain', 'Gran Bretaña'], weapon: ['狙击手', 'Sniper', 'Francotirador'] },
    { id: 'Africans', name: ['利比亚', 'Libya', 'Libia'], weapon: ['自爆卡车', 'Demolition Truck', 'Camión de demolición'] },
    { id: 'Arabs', name: ['伊拉克', 'Iraq', 'Irak'], weapon: ['辐射工兵', 'Desolator', 'Desolador'] },
    { id: 'Confederation', name: ['古巴', 'Cuba', 'Cuba'], weapon: ['恐怖分子', 'Terrorist', 'Terrorista'] },
    { id: 'Russians', name: ['苏俄', 'Russia', 'Unión Soviética'], weapon: ['磁能坦克', 'Tesla Tank', 'Tanque Tesla'] },
    { id: 'Observer', name: ['观察员', 'Observer', 'Observador'] },
];
export const COLOURS: { name: Texts; code: string }[] = [
    { name: ['金色', 'Gold', 'Oro'], code: '#e0d838' }, { name: ['红色', 'Red', 'Rojo'], code: '#f81810' }, { name: ['蓝色', 'Blue', 'Azul'], code: '#2269d4' }, { name: ['绿色', 'Green', 'Verde'], code: '#39d439' },
    { name: ['橙色', 'Orange', 'Naranja'], code: '#ffa017' }, { name: ['天蓝色', 'Sky blue', 'Celeste'], code: '#31d6e6' }, { name: ['紫色', 'Purple', 'Morado'], code: '#9528bd' }, { name: ['粉红色', 'Pink', 'Rosa'], code: '#ff9aef' },
];
