import { IniFile } from '@/data/IniFile';
/** What all of them have in common. They know no fear, need no orders and never lie down. */
const COMMON = `
Category=Soldier
TechLevel=-1
AllowedToStartInMultiplayer=no
Owner=British,French,Germans,Americans,Alliance,Russians,Confederation,Africans,Arabs
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
PhysicalSize=1
MovementZone=Infantry
Size=1
CrushSound=InfantrySquish
IsSelectableCombatant=yes
Pip=green
Fearless=yes
DetectDisguise=yes
ImmuneToPsionics=yes
ImmuneToVeins=yes
Trainable=no
Bombable=yes
`;
interface Dead {
    readonly name: string;
    /** Name of its text. */
    readonly title: string;
    /** Lines of the rules. */
    readonly rules: string;
    /** Whose picture and steps the classic view shows, which has none of the dead. */
    readonly image: string;
}
const walker = (name: string, image: string, strength = 90): Dead => ({
    name, title: 'ZWALK', image, rules: `Strength=${strength}\nArmor=none\nSpeed=3\nSight=6\nPrimary=ZBite\nCost=60\nPoints=5\nThreatPosed=8`,
});
const DEAD: readonly Dead[] = [
    walker('ZCIVA', 'CIVA'), walker('ZCIVB', 'CIVB'), walker('ZCIVC', 'CIVC'), walker('ZCIVD', 'CIV2'),
    { ...walker('ZSOLA', 'GI', 140), title: 'ZSOLDIER' }, { ...walker('ZSOLB', 'CONS', 140), title: 'ZSOLDIER' },
    { name: 'ZRUN', title: 'ZRUN', image: 'CIVC', rules: 'Strength=70\nArmor=none\nSpeed=6\nSight=8\nPrimary=ZBite\nCost=90\nPoints=8\nThreatPosed=12' },
    { name: 'ZDOG', title: 'ZDOG', image: 'DOG', rules: 'Strength=60\nArmor=none\nSpeed=8\nSight=9\nPrimary=ZBite\nNotHuman=yes\nCost=80\nPoints=8\nThreatPosed=12' },
    { name: 'ZSPIT', title: 'ZSPIT', image: 'CIVB', rules: 'Strength=110\nArmor=none\nSpeed=3\nSight=8\nPrimary=ZSpit\nCost=130\nPoints=12\nThreatPosed=16' },
    { name: 'ZBURST', title: 'ZBURST', image: 'CIVA', rules: 'Strength=160\nArmor=none\nSpeed=3\nSight=6\nPrimary=ZBite\nExplodes=yes\nDeathWeapon=ZGas\nCost=130\nPoints=12\nThreatPosed=16' },
    { name: 'ZBRUTE', title: 'ZBRUTE', image: 'FLAKT', rules: 'Strength=900\nArmor=plate\nSpeed=3\nSight=7\nPrimary=ZSmash\nCrushable=no\nCost=500\nPoints=50\nThreatPosed=30' },
    { name: 'ZBOSS', title: 'ZBOSS', image: 'SHK', rules: 'Strength=4500\nArmor=plate\nSpeed=2\nSight=9\nPrimary=ZCrush\nCrushable=no\nCost=2500\nPoints=300\nThreatPosed=60' },
];
/** Bites hurt people, and thin sheet metal somewhat; fists and claws of the big ones go through armour and walls. */
const WEAPONS = `
[ZBite]
Damage=22
ROF=22
Range=1.5
CellRangefinding=yes
Projectile=ZClaw
Speed=100
Warhead=ZBiteWH
[ZSmash]
Damage=75
ROF=35
Range=1.6
CellRangefinding=yes
Projectile=ZClaw
Speed=100
Warhead=ZSmashWH
[ZCrush]
Damage=170
ROF=40
Range=2
CellRangefinding=yes
Projectile=ZClaw
Speed=100
Warhead=ZCrushWH
[ZSpit]
Damage=28
ROF=55
Range=5.5
Projectile=ZSlime
Speed=20
Warhead=ZSpitWH
[ZGas]
Damage=70
ROF=1
Range=2
Projectile=Invisible
Speed=100
Warhead=ZGasWH
[ZClaw]
Inviso=yes
Image=none
SubjectToWalls=yes
[ZSlime]
Inviso=yes
Image=none
AA=yes
SubjectToElevation=yes
[ZBiteWH]
Verses=100%,85%,70%,45%,25%,15%,60%,35%,25%,100%,100%
InfDeath=1
Wall=yes
ProneDamage=110%
[ZSmashWH]
Verses=100%,100%,90%,100%,80%,65%,110%,90%,70%,100%,100%
InfDeath=2
Wall=yes
ProneDamage=100%
[ZCrushWH]
Verses=100%,100%,100%,100%,90%,80%,120%,110%,90%,100%,100%
InfDeath=2
Wall=yes
CellSpread=1
PercentAtMax=.4
AffectsAllies=no
ProneDamage=100%
[ZSpitWH]
Verses=100%,90%,80%,70%,45%,30%,70%,40%,30%,100%,100%
InfDeath=1
ProneDamage=80%
[ZGasWH]
Verses=100%,90%,60%,30%,15%,10%,20%,10%,5%,100%,100%
InfDeath=1
CellSpread=2.5
PercentAtMax=.35
AffectsAllies=no
ProneDamage=120%
`;
/** Numbers in the list of all people of the rules that nobody else uses. */
const FIRST_NUMBER = 9001;
/** What the rules of a match against the dead have in addition. */
export function createZombieRules(): IniFile {
    return new IniFile(`[InfantryTypes]\n${DEAD.map(({ name }, i) => `${FIRST_NUMBER + i}=${name}`).join('\n')}\n[Warheads]\n${['ZBiteWH', 'ZSmashWH', 'ZCrushWH', 'ZSpitWH', 'ZGasWH'].map((name, i) => `${FIRST_NUMBER + i}=${name}`).join('\n')}\n`
        + `${DEAD.map(({ name, title, image, rules }) => `[${name}]\nUIName=Name:${title}\nName=${name}\nImage=${image}${COMMON}${rules}`).join('\n')}\n${WEAPONS}`);
}
