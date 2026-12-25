import React, { useEffect, useMemo, useState } from 'react';
import {
    Button, Cell, Chat, ColourChip, Field, FileRow, Icon, IconButton, KeyHint, Lamp, List, ListRow, MapPhoto, NationFlag, Notice, PixelTitle, Plate, PrimaryButton, ProgressRuler, Question,
    ReadyCell, Row, ScrollArea, Select, Setting, Slider, StatBar, Table, Tabs, useScale, Words, type ChatLine, type IconName, type SelectOption,
} from '@/gui/shell/parts';
import { ICONS } from '@/gui/shell/parts/icons';
import { invented } from './inventedMap';
import { COLOURS, NATIONS, SHEETS, WIDTHS, type Say, type Width } from './partsWords';
interface PartsPageProps {
    locale: string;
    /** Sheet and width of the words, as in `match` or `match-es`. */
    first?: string;
}
/** All parts of the menus in all their states, on six sheets. The foot says what is under the pointer or has the focus, as in the menus. */
export const PartsPage: React.FC<PartsPageProps> = ({ locale, first = '' }) => {
    const [start, words] = first.split('-');
    const [sheet, setSheet] = useState(SHEETS.some(({ id }) => id === start) ? start : SHEETS[0].id), { px, rem } = useScale();
    const [width, setWidth] = useState<Width>(WIDTHS.find(({ id }) => id === words)?.id ?? (locale.startsWith('zh') ? 'zh' : 'en'));
    const say: Say = (...texts) => texts[WIDTHS.findIndex(({ id }) => id === width)] ?? texts[1];
    const foot = useFoot();
    const Sheet = { controls: Controls, options: Options, lists: Lists, match: Match, questions: Questions, score: Score, icons: Icons }[sheet] ?? Controls;
    return (<div className="parts-page">
      <style>{STYLE}</style>
      <header>
        <IconButton icon="back" label={say('返回', 'Back', 'Volver')} onClick={() => (location.hash = '#/tests/scene')}/>
        <PixelTitle text={say('界面部件', 'Parts of the menus', 'Piezas de los menús')} level={1}/>
        <Words label="Language" tabs={WIDTHS} value={width} onChange={setWidth}/>
        <span>{`rem ${rem.toFixed(1)}  px ${px}`}</span>
      </header>
      <Tabs label="Sheets" tabs={SHEETS.map(({ id, name }) => ({ id, label: say(...name) }))} value={sheet} onChange={setSheet}/>
      <main><ScrollArea><Sheet key={`${sheet} ${width}`} say={say}/></ScrollArea></main>
      <footer><b>{foot?.title}</b>{foot?.text}</footer>
    </div>);
};
/** What the foot of the menus would say. */
function useFoot(): { title?: string; text?: string } | undefined {
    const [foot, setFoot] = useState<{ title?: string; text?: string }>();
    useEffect(() => {
        const show = ({ target }: Event): void => {
            const part = target instanceof Element ? target.closest<HTMLElement>('[data-r-tooltip]') : null;
            setFoot(part ? { title: part.dataset.rTitle, text: part.dataset.rTooltip } : undefined);
        };
        document.addEventListener('mouseover', show);
        document.addEventListener('focusin', show);
        return () => {
            document.removeEventListener('mouseover', show);
            document.removeEventListener('focusin', show);
        };
    }, []);
    return foot;
}
interface SheetProps {
    say: Say;
}
const nothing = (): void => undefined;
function useNations(say: Say): SelectOption<string>[] {
    return useMemo(() => NATIONS.map(({ id, name, weapon }) => ({ value: id, text: say(...name), more: weapon && say(...weapon), mark: <NationFlag nation={id}/> })), [say]);
}
const Controls: React.FC<SheetProps> = ({ say }) => {
    const [speed, setSpeed] = useState(6), [money, setMoney] = useState(10000), [units, setUnits] = useState(0), [map, setMap] = useState('all'), [nation, setNation] = useState('Americans');
    const [lamps, setLamps] = useState({ bridges: true, crates: false, long: true }), [text, setText] = useState(''), [name, setName] = useState('Player 1'), [note, setNote] = useState(''), [colour, setColour] = useState(1), [isLoud, setLoud] = useState(true);
    const why = say('还有玩家没有准备好。', 'Not everybody is ready yet.', 'Todavía hay jugadores que no están preparados.'), nations = useNations(say);
    const places: SelectOption<string>[] = [
        { value: 'all', text: say('人数不限', 'Any number', 'Cualquier número de jugadores') }, { value: '2', text: say('2 人', '2 players', '2 jugadores') },
        { value: '4', text: say('4 人', '4 players', '4 jugadores'), taken: true }, { value: '8', text: say('8 人', '8 players', '8 jugadores'), disabled: true, why: say('没有这样的地图。', 'There is no such map.', 'No hay ningún mapa así.') },
        { value: 'own', text: say('自定义地图', 'Own maps', 'Mapas propios del jugador'), more: '124' },
    ];
    return (<div className="parts-two">
      <Plate title={say('滑块和开关', 'Sliders and lamps', 'Reglas y lámparas')}>
        <div className="parts-three">
          <Slider label={say('游戏速度', 'Game speed', 'Velocidad del juego')} value={speed} min={0} max={6} onChange={setSpeed}/>
          <Slider label={say('资金', 'Credits', 'Créditos iniciales')} value={money} min={5000} max={10000} step={500} onChange={setMoney}/>
          <Slider label={say('部队数', 'Unit count', 'Número de unidades')} value={units} min={0} max={10} onChange={setUnits}/>
          <Lamp label={say('可摧毁桥梁', 'Bridges can be destroyed', 'Los puentes se pueden destruir')} on={lamps.bridges} hint={say('桥梁可以通过强制射击来摧毁。', 'Bridges can be destroyed by forced fire.', 'Los puentes se destruyen con fuego forzado.')} onChange={(bridges) => setLamps({ ...lamps, bridges })}/>
          <Lamp label={say('升级工具箱', 'Crates', 'Cajas de mejora')} on={lamps.crates} onChange={(crates) => setLamps({ ...lamps, crates })}/>
          <Lamp label={say('于盟友建造场旁建设', 'Build beside allied construction yards', 'Construir junto al centro de construcción de un aliado')} on={lamps.long} onChange={(long) => setLamps({ ...lamps, long })}/>
          <Slider label={say('游戏速度', 'Game speed', 'Velocidad del juego')} value={4} min={0} max={6} disabled why={why} onChange={nothing}/>
          <Lamp label={say('超级武器', 'Superweapons', 'Superarmas')} on disabled why={why} onChange={nothing}/>
          <Lamp label={say('多位工程师', 'Multi engineer', 'Varios ingenieros')} on={false} disabled why={why} onChange={nothing}/>
        </div>
      </Plate>
      <Plate title={say('按钮', 'Buttons', 'Botones')}>
        <div className="parts-row"><PrimaryButton label={say('开始游戏', 'Start game', 'Empezar la partida')} onClick={nothing}/></div>
        <div className="parts-row"><PrimaryButton label={say('开始游戏', 'Start game', 'Empezar la partida ahora mismo')} disabled why={why} onClick={nothing}/></div>
        <div className="parts-pair"><Button tall label={say('自定义地图', 'Own map', 'Mapa propio')} icon="load" onClick={nothing}/><PrimaryButton label={say('使用地图', 'Use this map', 'Usar este mapa')} onClick={nothing}/></div>
        <div className="parts-row">
          <Button label={say('更换地图', 'Change map', 'Elegir otro mapa')} icon="search" hint={say('重新选择模式和地图。', 'Choose another mode and map.', 'Elige otro modo y otro mapa.')} onClick={nothing}/>
          <Button label={say('随机播放', 'Shuffle', 'Orden aleatorio')} pressed onClick={nothing}/>
          <Button label={say('删除', 'Delete', 'Eliminar')} icon="trash" danger onClick={nothing}/>
          <Button label={say('邀请玩家', 'Invite players', 'Invitar a jugadores')} icon="team" disabled why={why} onClick={nothing}/>
          <IconButton icon={isLoud ? 'sound' : 'mute'} label={say('声音', 'Sound', 'Sonido')} onClick={() => setLoud(!isLoud)}/>
          <IconButton icon="full" label={say('全屏', 'Full screen', 'Pantalla completa')} pressed onClick={nothing}/>
          <IconButton icon="trash" label={say('删除', 'Delete', 'Eliminar')} disabled why={why} onClick={nothing}/>
        </div>
        <div className="parts-three">
          <Select label={say('人数', 'Players', 'Jugadores')} value={map} options={places} onChange={setMap}/>
          <Select label={say('阵营', 'Country', 'País')} value={nation} options={nations} onChange={setNation}/>
          <Select label={say('颜色', 'Colour', 'Color')} value={colour} markOnly options={COLOURS.map(({ name: words, code }, i) => ({ value: i, text: say(...words), mark: <ColourChip colour={code}/>, taken: i === 3 }))} onChange={setColour}/>
          <Select label={say('队伍', 'Team', 'Equipo')} value="A" options={[{ value: 'A', text: 'A' }]} disabled why={why} onChange={nothing}/>
          <Select label={say('阵营', 'Country', 'País')} value="Random" options={nations} onChange={nothing}/>
          <Select label={say('阵营', 'Country', 'País')} value="Alliance" options={nations} disabled why={why} onChange={nothing}/>
        </div>
      </Plate>
      <Plate title={say('输入框', 'Fields', 'Campos')}>
        <div className="parts-three">
          <Field label={say('寻找地图', 'Find a map', 'Buscar un mapa')} placeholder={say('寻找地图', 'Find a map', 'Buscar un mapa')} icon="search" value={text} onChange={setText}/>
          <Field label={say('玩家名称', 'Name', 'Nombre')} value={name} maxLength={20} onChange={setName}/>
          <Field label={say('密码', 'Password', 'Contraseña')} kind="password" value="Allied" onChange={nothing}/>
          <Field label={say('服务器地址', 'Address of the server', 'Dirección del servidor')} caption value="ws://192.168.1.20:4100" error={say('连接不上这个地址。', 'Nobody answers at this address.', 'Nadie responde en esta dirección.')} onChange={nothing}/>
          <Field label={say('连接代码', 'Code', 'Código')} caption readOnly value="v=0 o=- 46117317 2 IN IP4 127.0.0.1"/>
          <Field label={say('不能修改', 'Not now', 'Ahora no')} caption disabled why={why} value="Player 1" onChange={nothing}/>
          <Field label={say('房间号', 'Number of the room', 'Número de la sala')} caption large value="DD04BE" maxLength={6} onChange={nothing}/>
          <Field className="parts-wide" label={say('说明', 'What happened', 'Qué ha pasado')} caption lines={3} placeholder={say('当时发生了什么？', 'What happened?', '¿Qué ha pasado?')} value={note} onChange={setNote}/>
        </div>
      </Plate>
      <Plate title={say('按键和进度', 'Keys and progress', 'Teclas y progreso')}>
        <div className="parts-row"><KeyHint keys="↑ ↓ ← →" label={say('选择', 'Choose', 'Elegir')}/><KeyHint keys="Enter" label={say('确定', 'OK', 'Aceptar')}/><KeyHint keys="Esc" label={say('返回', 'Back', 'Volver')}/><KeyHint keys="Ctrl + 1" bright/><KeyHint keys="F2" bright/></div>
        <ProgressRuler label="Import" share={0.62} text="62 %"/>
        <ProgressRuler label="Search"/>
        <div className="parts-row"><ProgressRuler label="Storage" share={0.38} small/></div>
      </Plate>
    </div>);
};
const Options: React.FC<SheetProps> = ({ say }) => {
    const [scroll, setScroll] = useState(3), [volume, setVolume] = useState([0.7, 0.45, 0.5]), [on, setOn] = useState([true, false, true]), [quality, setQuality] = useState(0);
    const levels = [say('自动', 'Automatic', 'Automático según el equipo'), say('极高', 'Ultra', 'Ultra'), say('高', 'High', 'Alto'), say('中', 'Medium', 'Medio'), say('低', 'Low', 'Bajo'), say('最低（老设备）', 'Minimal (old devices)', 'Mínimo (equipos antiguos)')];
    const speeds = [say('最慢', 'Slowest', 'El más lento'), say('很慢', 'Slower', 'Muy lento'), say('较慢', 'Slow', 'Lento'), say('中等', 'Medium', 'Medio'), say('较快', 'Fast', 'Rápido'), say('很快', 'Faster', 'Muy rápido'), say('最快', 'Fastest', 'El más rápido')];
    const kinds = [say('主音量', 'Master volume', 'Volumen general'), say('背景音乐', 'Music', 'Música de fondo'), say('播报员', 'Announcer', 'Voz del locutor')];
    return (<Plate className="parts-sheet">
      <div>
        <h2 className="th-heading">{say('图形设置', 'Picture', 'Imagen')}</h2>
        <Setting label={say('特效质量', 'Quality of effects', 'Calidad de los efectos')} hint={say('粒子、爆炸、天气的数量。', 'How many particles, explosions and clouds there are.', 'Cuántas partículas, explosiones y nubes hay.')}><Select label={say('特效质量', 'Quality of effects', 'Calidad de los efectos')} value={quality} options={levels.map((text, value) => ({ value, text }))} onChange={setQuality}/></Setting>
        <Setting label={say('卷动速率', 'Scroll rate', 'Velocidad de desplazamiento')}><Slider inline label={say('卷动速率', 'Scroll rate', 'Velocidad de desplazamiento')} value={scroll} min={0} max={6} write={(value) => speeds[value]} onChange={setScroll}/></Setting>
        <Setting label={say('血腥效果', 'Gore', 'Efectos de sangre')}><Lamp hideLabel label={say('血腥效果', 'Gore', 'Efectos de sangre')} on={on[0]} onChange={(is) => setOn([is, on[1], on[2]])}/></Setting>
        <Setting label={say('屏幕震动', 'Screen shake', 'Temblor de la pantalla')}><Lamp hideLabel label={say('屏幕震动', 'Screen shake', 'Temblor de la pantalla')} on={on[1]} onChange={(is) => setOn([on[0], is, on[2]])}/></Setting>
        <Setting label={say('分辨率', 'Resolution', 'Resolución')} hint={say('对局中不能修改。', 'Cannot be changed during a match.', 'No se puede cambiar durante una partida.')}><Select label={say('分辨率', 'Resolution', 'Resolución')} disabled why={say('对局中不能修改。', 'Cannot be changed during a match.', 'No se puede cambiar durante una partida.')} value={0} options={[{ value: 0, text: '1920 × 1080' }]} onChange={nothing}/></Setting>
      </div>
      <div>
        <h2 className="th-heading">{say('音量', 'Volume', 'Volumen')}</h2>
        {kinds.map((kind, i) => <Setting key={kind} label={kind}><Slider inline label={kind} value={volume[i]} min={0} max={1} step={0.05} write={(value) => `${Math.round(value * 100)}`} onChange={(value) => setVolume(volume.map((old, k) => (k === i ? value : old)))}/></Setting>)}
        <Setting label={say('高清图标', 'High resolution icons', 'Iconos de alta resolución')}><Lamp hideLabel label={say('高清图标', 'High resolution icons', 'Iconos de alta resolución')} on={on[2]} onChange={(is) => setOn([on[0], on[1], is])}/></Setting>
      </div>
    </Plate>);
};
const Lists: React.FC<SheetProps> = ({ say }) => {
    const [row, setRow] = useState(3), [tune, setTune] = useState(1), [file, setFile] = useState(2), [kind, setKind] = useState('all'), [text, setText] = useState('');
    const names = [say('冰天雪地', 'Cold war', 'Guerra fría'), say('北极圈', 'Arctic circle', 'Círculo polar ártico'), say('孤岛求生', 'Lone island', 'La isla solitaria'), say('重返巴黎', 'Back to Paris', 'Regreso a París'), say('沙漠之狐', 'Desert fox', 'El zorro del desierto'), say('大桥', 'The great bridge', 'El gran puente de la bahía de San Francisco')];
    const maps = Array.from({ length: 40 }, (_, i) => ({ name: i < names.length ? names[i] : `${names[i % names.length]} ${Math.floor(i / names.length) + 1}`, places: [2, 4, 8, 4, 6, 3][i % 6] })).filter(({ name }) => name.toLowerCase().includes(text.trim().toLowerCase()));
    const kinds = [say('全部', 'All', 'Todos'), say('作战', 'Battle', 'Batalla'), say('巨富', 'Megawealth', 'Megariqueza'), say('陆地战争', 'Land rush', 'Carrera por el terreno'), say('肉搏战', 'Free for all', 'Todos contra todos'), say('海军大战', 'Naval war', 'Guerra naval')];
    return (<div className="parts-two parts-tall">
      <Plate>
        <Field label={say('寻找地图', 'Find a map', 'Buscar un mapa')} placeholder={say('寻找地图', 'Find a map', 'Buscar un mapa')} icon="search" value={text} onChange={setText}/>
        <Words label={say('模式', 'Mode', 'Modo')} tabs={kinds.map((label, i) => ({ id: i ? label : 'all', label, disabled: i === 5, why: say('没有这样的地图。', 'There is no such map.', 'No hay ningún mapa así.') }))} value={kind} onChange={setKind}/>
        <List label={say('地图', 'Maps', 'Mapas')} empty={say('没有符合条件的地图', 'No map fits', 'No hay ningún mapa que coincida')} foot={<><span>{say(`${maps.length} 张地图`, `${maps.length} maps`, `${maps.length} mapas`)}</span><span>{say('官方 46 · 自定义 124', 'Official 46 · own 124', 'Oficiales 46 · propios 124')}</span></>}>
          {maps.map(({ name, places }, i) => <ListRow key={name} title={name} picture={<MapPhoto small label={name} picture={invented(i, 96, 54)}/>} detail={kinds.slice(1, 3).join(' · ')} value={places > 2 ? `2-${places}` : '2'} chosen={i === row} onChoose={() => setRow(i)} onUse={nothing}/>)}
        </List>
      </Plate>
      <div className="parts-stack">
        <Plate>
          <List label={say('音乐', 'Music', 'Música')}>
            {['Grinder', 'Power', 'Fortification', 'In Deep', 'Tension', say('红场', 'Red square', 'Plaza Roja'), 'Jank', 'Industrofunk', 'Eagle Hunter', 'Burn'].map((name, i) => <ListRow key={name} small title={name} value={`${3 + (i % 3)}:${String(10 + i * 4)}`} chosen={i === tune} disabled={i === 4} why={say('没有导入这首曲子。', 'This piece was not imported.', 'Esta pieza no se ha importado.')} onChoose={() => setTune(i)}/>)}
          </List>
        </Plate>
        <Plate>
          <List label={say('文件', 'Files', 'Archivos')}>
            {[['folder', say('回放', 'Replays', 'Repeticiones')], ['folder', say('地图', 'Maps', 'Mapas')], ['file', 'arctic circle.map'], ['file', 'match-80d5-1.json'], ['file', say('一个名字特别特别长的自定义地图文件.map', 'a very long name of a map that somebody has made.map', 'un nombre muy largo de un mapa que alguien ha hecho en casa.map')]].map(([type, name], i) => <FileRow key={name} kind={type as 'folder' | 'file'} name={name} detail={i < 2 ? `${i * 12 + 3}` : undefined} size={i < 2 ? '' : `${120 + i * 37} KB`} date="2026-12-24" chosen={i === file} onChoose={() => setFile(i)} onUse={nothing}/>)}
          </List>
        </Plate>
        <Plate><List label="Empty" empty={say('还没有录像，打完一局会自动保存', 'There are no replays yet. Every match is kept by itself.', 'Todavía no hay repeticiones. Cada partida se guarda sola.')}/></Plate>
      </div>
    </div>);
};
const Match: React.FC<SheetProps> = ({ say }) => {
    const nations = useNations(say), [own, setOwn] = useState({ nation: 'Americans', colour: 0, start: 1, team: 0 }), [name, setName] = useState('Player 1'), [bot, setBot] = useState('easy');
    const [lines, setLines] = useState<ChatLine[]>([
        { text: say('北极熊 加入了房间。', 'Polar bear has joined.', 'Oso polar ha entrado en la sala.') }, { from: say('北极熊', 'Polar bear', 'Oso polar'), colour: COLOURS[1].code, text: say('我从北边进攻，你守住矿区', 'I attack from the north, you hold the ore', 'Yo ataco por el norte, tú defiende el mineral') },
        { from: 'Kirov_Reporting', colour: COLOURS[2].code, text: say('大桥断了就走西边的路', 'If the bridge is down take the road in the west', 'Si el puente cae, toma el camino del oeste') },
        { from: 'Tanya', colour: COLOURS[4].code, kind: 'whisper', text: say('看看这张图 https://example.com/map', 'Look at this map https://example.com/map', 'Mira este mapa https://example.com/map') },
        { kind: 'operator', text: say('服务器将在 10 分钟后重启。', 'The server restarts in ten minutes.', 'El servidor se reinicia en diez minutos.') },
    ]);
    const head = [say('玩家', 'Player', 'Jugador'), say('阵营', 'Country', 'País'), say('颜色', 'Colour', 'Color'), say('起始位置', 'Start', 'Posición inicial'), say('队伍', 'Team', 'Equipo')];
    const starts = Array.from({ length: 8 }, (_, i) => ({ value: i + 1, text: String(i + 1), taken: i === 1 || i === 2 })), teams = ['A', 'B', 'C', 'D'].map((text, value) => ({ value, text }));
    const colours = [{ value: -1, text: '???', mark: <ColourChip/> }, ...COLOURS.map(({ name: words, code }, i) => ({ value: i, text: say(...words), mark: <ColourChip colour={code}/>, taken: i === 1 }))];
    const nameOf = (id: string): string => nations.find(({ value }) => value === id)?.text ?? '';
    const bots = [{ value: 'easy', text: say('AI-弱智', 'Easy AI', 'IA fácil') }, { value: 'medium', text: say('AI-普通', 'Medium AI', 'IA normal'), more: say('会建设基地、训练部队并发起进攻', 'Builds a base, trains troops and attacks', 'Construye una base y ataca') }, { value: 'shut', text: say('关闭', 'Closed', 'Cerrado') }];
    const flags = [{ x: 0.2, y: 0.36, colour: COLOURS[0].code, own: true }, { x: 0.52, y: 0.27, colour: COLOURS[1].code }, { x: 0.83, y: 0.5, colour: COLOURS[4].code }, { x: 0.44, y: 0.86 }];
    return (<div className="parts-two parts-match">
      <div className="parts-stack">
        <Plate>
          <Table label={head[0]} head={head} columns="minmax(0, 1.25fr) minmax(0, 1.3fr) 5.1rem 5.1rem 5.1rem" narrow="minmax(0, 1.15fr) minmax(0, 1.3fr) 4.5rem 4.5rem 4.5rem">
            <Row own>
              <Field label={head[0]} value={name} maxLength={20} onChange={setName}/>
              <Select label={head[1]} value={own.nation} options={nations} onChange={(nation) => setOwn({ ...own, nation })}/>
              <Select label={head[2]} value={own.colour} options={colours} markOnly onChange={(colour) => setOwn({ ...own, colour })}/>
              <Select label={head[3]} value={own.start} options={starts} onChange={(start) => setOwn({ ...own, start })}/>
              <Select label={head[4]} value={own.team} options={teams} onChange={(team) => setOwn({ ...own, team })}/>
            </Row>
            <Row shut={bot === 'shut'}>
              <Select label={head[0]} value={bot} options={bots} onChange={setBot}/>
              <Select label={head[1]} value="Alliance" options={nations} onChange={nothing}/>
              <Select label={head[2]} value={1} options={colours} markOnly onChange={nothing}/>
              <Select label={head[3]} value={2} options={starts} onChange={nothing}/>
              <Select label={head[4]} value={1} options={teams} onChange={nothing}/>
            </Row>
            <Row shut>
              <Select label={head[0]} value="shut" options={bots} onChange={nothing}/>
              <Select label={head[1]} value="Random" options={nations} onChange={nothing}/>
              <Select label={head[2]} value={-1} options={colours} markOnly onChange={nothing}/>
              <Select label={head[3]} value={3} options={starts} onChange={nothing}/>
              <Select label={head[4]} value={0} options={teams} onChange={nothing}/>
            </Row>
          </Table>
        </Plate>
        <Plate>
          <Table label={head[0]} head={[...head, say('准备', 'Ready', 'Listo')]} columns="minmax(0, 1.35fr) minmax(0, 1.15fr) 4.7rem 4.7rem 4.7rem 5.4rem" narrow="minmax(0, 1.4fr) minmax(0, 1.12fr) 4.5rem 4.3rem 3.9rem 5.4rem">
            <Row own>
              <Cell strong><Icon name="host"/>{'Commander 80D5'}</Cell><Select label={head[1]} value={own.nation} options={nations} onChange={nothing}/><Select label={head[2]} value={0} options={colours} markOnly onChange={nothing}/>
              <Select label={head[3]} value={1} options={starts} onChange={nothing}/><Select label={head[4]} value={0} options={teams} onChange={nothing}/><ReadyCell ready text={say('房主', 'Host', 'Anfitrión')}/>
            </Row>
            {['Russians', 'French'].map((nation, i) => (<Row key={nation}>
              <Cell strong aside={say(`${28 + i * 48} 毫秒`, `${28 + i * 48} ms`, `${28 + i * 48} ms`)}>{['北极熊', 'Kirov_Reporting'][i]}</Cell><Cell><NationFlag nation={nation}/>{nameOf(nation)}</Cell><Cell><ColourChip colour={COLOURS[i + 1].code}/></Cell>
              <Cell>{String(i + 2)}</Cell><Cell>{'AB'[i]}</Cell><ReadyCell ready={i === 0} text={i ? say('未准备', 'Not yet', 'Todavía no') : say('已准备', 'Ready', 'Listo')}/>
            </Row>))}
            <Row><Cell idle hint={say('这张地图只有 4 个起始位置。', 'This map has only four start places.', 'Este mapa solo tiene cuatro posiciones iniciales.')}>{say('关闭', 'Closed', 'Cerrado')}</Cell><Cell idle/><Cell idle/><Cell idle/><Cell idle/><Cell idle/></Row>
          </Table>
        </Plate>
      </div>
      <div className="parts-stack">
        <MapPhoto label={say('重返巴黎', 'Back to Paris', 'Regreso a París')} picture={invented(3, 232, 130)} starts={flags.map((flag, i) => ({ ...flag, hint: say(`起始位置 ${i + 1}，点击移到这里。`, `Start place ${i + 1}, click to move here.`, `Posición ${i + 1}, pulsa para ponerte aquí.`) }))} onPick={nothing} corner={say('自定义地图', 'Own map', 'Mapa propio')}/>
        <Plate className="parts-chat"><Chat label={say('聊天', 'Chat', 'Chat')} lines={lines} placeholder={say('对所有人说', 'To everybody', 'Para todos')} sendLabel={say('发送', 'Send', 'Enviar')} onName={nothing} onSend={(text) => setLines([...lines, { from: 'Commander 80D5', colour: COLOURS[0].code, text }])}/></Plate>
      </div>
    </div>);
};
type Asked = 'notice' | 'confirm' | 'danger' | 'input' | 'error' | 'wait' | 'long' | undefined;
const Questions: React.FC<SheetProps> = ({ say }) => {
    const [asked, setAsked] = useState<Asked>(), [name, setName] = useState('北极圈 2026-12-24'), [notes, setNotes] = useState<string[]>([]);
    const close = (): void => setAsked(undefined), ok = say('确定', 'OK', 'Aceptar'), cancel = say('取消', 'Cancel', 'Cancelar');
    useEffect(() => {
        if (asked === 'wait') {
            const timer = setTimeout(close, 3000);
            return () => clearTimeout(timer);
        }
    }, [asked]);
    useEffect(() => {
        if (notes.length) {
            const timer = setTimeout(() => setNotes(notes.slice(1)), 2200);
            return () => clearTimeout(timer);
        }
    }, [notes]);
    const labels: Record<NonNullable<Asked>, string> = {
        notice: say('消息', 'Message', 'Mensaje'), confirm: say('是或否', 'Yes or no', 'Sí o no'), danger: say('会丢失东西', 'Something is lost', 'Se pierde algo'), input: say('带输入框', 'With a field', 'Con un campo'), error: say('错误', 'Error', 'Error'),
        wait: say('等待', 'Wait', 'Espera'), long: say('很长的文字', 'Long words', 'Un texto muy largo'),
    };
    return (<Plate title={say('问题和提示', 'Questions and notices', 'Preguntas y avisos')}>
      <div className="parts-row">
        {(Object.keys(labels) as NonNullable<Asked>[]).map((kind) => <Button key={kind} className={`ask-${kind}`} label={labels[kind]} onClick={() => setAsked(kind)}/>)}
        <Button className="ask-note" label={say('短提示', 'Short notice', 'Aviso breve')} onClick={() => setNotes([...notes, say('已复制到剪贴板', 'Copied', 'Copiado al portapapeles')].slice(-3))}/>
      </div>
      {asked === 'notice' && <Question title={say('提示', 'Notice', 'Aviso')} buttons={[{ label: ok, onClick: close }]}>{say('需要至少两名玩家才能开始。', 'At least two players are needed to start.', 'Hacen falta al menos dos jugadores para empezar.')}</Question>}
      {asked === 'confirm' && <Question kind="question" title={say('退出战斗', 'Leave the battle', 'Abandonar la batalla')} buttons={[{ label: say('继续战斗', 'Fight on', 'Seguir luchando'), onClick: close }, { label: say('退出战斗', 'Leave', 'Abandonar la batalla'), onClick: close }]}>{say('你的部队会留在战场上，由盟友接管。\n\n录像会自动保存。', 'Your troops stay on the battlefield, your allies take them over.\n\nThe replay is kept.', 'Tus tropas se quedan en el campo de batalla y tus aliados las asumen.\n\nLa repetición se guarda sola.')}</Question>}
      {asked === 'danger' && <Question kind="question" title={say('删除录像', 'Delete the replay', 'Eliminar la repetición')} buttons={[{ label: cancel, onClick: close }, { label: say('删除', 'Delete', 'Eliminar'), danger: true, onClick: close }]}>{say('“重返巴黎 2026-12-24”会被永久删除。', '“Back to Paris 2026-12-24” will be gone for ever.', '«Regreso a París 2026-12-24» se eliminará para siempre.')}</Question>}
      {asked === 'input' && (<Question kind="input" title={say('保留录像', 'Keep the replay', 'Guardar la repetición')} onClose={close} buttons={[{ label: cancel, onClick: close }, { label: say('保存', 'Keep', 'Guardar'), main: true, disabled: !name.trim(), why: say('请先写一个名字。', 'It needs a name.', 'Hace falta un nombre.'), onClick: close }]}>
          <Field label={say('录像名称', 'Name of the replay', 'Nombre de la repetición')} caption selectAll value={name} onChange={setName} onSubmit={() => name.trim() && close()}/>
        </Question>)}
      {asked === 'error' && <Question kind="error" title={say('错误', 'Error', 'Error')} buttons={[{ label: ok, onClick: close }]}>{say('下载失败。\n请检查网络后重试。', 'The download has failed.\nCheck the connection and try again.', 'La descarga ha fallado.\nComprueba la conexión e inténtalo de nuevo.')}</Question>}
      {asked === 'wait' && <Question kind="wait" title={say('正在连接', 'Connecting', 'Conectando')} buttons={[]}>{say('正在连接服务器…', 'Waiting for an answer of the server…', 'Esperando una respuesta del servidor…')}</Question>}
      {asked === 'long' && <Question kind="error" title={say('电脑玩家出错', 'Fault of a computer player', 'Fallo de un jugador controlado por el ordenador')} buttons={[{ label: ok, onClick: close }, { label: say('复制文本', 'Copy the text', 'Copiar el texto'), onClick: close }]}>{Array.from({ length: 30 }, (_, i) => say(`第 ${i + 1} 行：${'这一行说明出了什么问题，在哪里。'.repeat(1 + (i % 3))}`, `Line ${i + 1}: ${'this line says what went wrong and where. '.repeat(1 + (i % 3))}`, `Línea ${i + 1}: ${'esta línea dice qué ha fallado y dónde. '.repeat(1 + (i % 3))}`)).join('\n\n')}</Question>}
      {notes.length > 0 && <Notice messages={notes}/>}
    </Plate>);
};
const Score: React.FC<SheetProps> = ({ say }) => {
    const nations = useNations(say), men = [['Player 1', 'Americans', 14820, 212, 87], [say('AI-普通', 'Medium AI', 'IA normal'), 'British', 11240, 148, 102], [say('AI-普通', 'Medium AI', 'IA normal'), 'Russians', 9310, 121, 187], [say('AI-弱智', 'Easy AI', 'IA fácil'), 'Arabs', 4060, 58, 171]] as [string, string, number, number, number][];
    const head = [say('玩家', 'Player', 'Jugador'), say('国家', 'Country', 'País'), say('分数', 'Score', 'Puntuación'), say('摧毁数', 'Kills', 'Destruidos'), say('损失数', 'Losses', 'Pérdidas')], top = (k: 2 | 3 | 4): number => Math.max(...men.map((man) => man[k]));
    return (<div className="parts-stack">
      <div className="parts-row"><PixelTitle text={say('胜利！', 'Victory!', '¡Victoria!')} size={7.6}/><PixelTitle text={say('战败', 'Defeat', 'Derrota')} size={4.7} tone="red"/><PixelTitle text={say('遭遇战', 'Skirmish', 'Escaramuza')} size={4.7}/><PixelTitle text={say('遭警戴', 'Room DD04', 'Sala DD04')} size={2.1} tone="blue"/><PixelTitle text={say('选择地图', 'Choose a map', 'Elegir un mapa')} tone="plain"/></div>
      <Plate>
        <Table lines label={head[2]} head={head} columns="minmax(0, 1.5fr) 9rem repeat(3, minmax(0, 1fr))">
          {men.map(([name, nation, ...numbers], i) => (<Row key={i} own={!i} shut={i > 1}>
            <Cell strong><i className="parts-mark" style={{ background: COLOURS[i].code }}/>{name}<Icon name={i < 2 ? 'star' : 'skull'}/></Cell><Cell><NationFlag nation={nation}/>{nations.find(({ value }) => value === nation)?.text}</Cell>
            {numbers.map((value, k) => <StatBar key={k} label={head[k + 2]} value={value} most={top((k + 2) as 2 | 3 | 4)} colour={COLOURS[i].code} order={i + k}/>)}
          </Row>))}
        </Table>
      </Plate>
    </div>);
};
const Icons: React.FC<SheetProps> = () => (<Plate><div className="parts-icons">
    {(Object.keys(ICONS) as IconName[]).map((name) => <span key={name}><Icon name={name} size={2}/>{name}</span>)}
    {NATIONS.map(({ id }) => <span key={id}><NationFlag nation={id} size={4.4}/>{id}</span>)}
  </div></Plate>);
/** Only for this page: where the samples stand. */
const STYLE = `
.parts-page { position: absolute; inset: 0; display: grid; grid-template: 5.4rem minmax(0, 1fr) 3.6rem / 12.5rem minmax(0, 1fr); gap: 0 1.2rem; padding: 0 3.6vw; -webkit-font-smoothing: auto; background: #0c2036 linear-gradient(120deg, #0a1a30, #14324d 60%, #0b1c33); color: var(--text); font: 500 1rem/1.35 var(--face); }
.parts-page > header { grid-column: 1 / -1; display: flex; align-items: center; gap: 1.1rem; min-width: 0; } .parts-page > header > span:last-child { margin-left: auto; color: var(--dim); white-space: pre; }
.parts-page > main { display: flex; min-width: 0; min-height: 0; } .parts-page > footer { grid-column: 1 / -1; display: flex; align-items: center; gap: 1em; white-space: nowrap; overflow: hidden; } .parts-page > footer b { color: var(--amber); font-weight: 600; }
.parts-page .th-plate { padding: .7rem 1.2rem 1rem; } .parts-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1rem; align-items: start; } .parts-match { grid-template-columns: clamp(41rem, 54vw, 58rem) minmax(0, 30rem); }
@media (max-aspect-ratio: 3 / 2) { .parts-two { grid-template-columns: minmax(0, 1fr); } .parts-match { grid-template-columns: 41rem minmax(0, 1fr); } .parts-page { grid-template-columns: 9.4rem minmax(0, 1fr); padding: 0 1.75rem; } }
.parts-row { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem 1rem; margin-top: .7rem; } .parts-three { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .5rem 1.1rem; margin-top: .7rem; align-items: start; } .parts-wide { grid-column: span 2; }
.parts-pair { display: flex; gap: .7rem; width: min(100%, 30rem); margin-top: .7rem; } .parts-pair .th-primary { flex: 1; }
.parts-stack { display: grid; gap: 1rem; min-width: 0; } .parts-tall .th-list { height: 24rem; } .parts-tall .parts-stack .th-list { height: 10.5rem; } .parts-chat { display: flex; height: 15.8rem; }
.parts-sheet { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 2.8rem; } .parts-sheet > div { display: flex; flex-direction: column; } .parts-mark { flex: none; width: calc(var(--px) * 3); height: 1.7rem; }
.parts-icons { display: flex; flex-wrap: wrap; gap: 1.2rem; padding-top: .8rem; } .parts-icons span { display: grid; justify-items: center; align-content: space-between; gap: .5rem; width: 6.4rem; height: 4.6rem; font-size: var(--small); }
`;
