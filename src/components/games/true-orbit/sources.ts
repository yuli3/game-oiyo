/** Where each story and number was read, checked on 26 December 2026. Shown under the game; SOURCES.md has the maps. */
import type { BodyId } from './core';

const N = 'https://www.nasa.gov/';
const S = 'https://science.nasa.gov/';
const APOLLO = `${N}wp-content/uploads/static/history/SP-4029/`;

/** By mission id. 'raise' tells no event, only how orbits work. */
export const STORY_SOURCES: Record<string, string[]> = {
  round: [`${N}history/25-years-ago-nasa-partners-begin-space-station-assembly/`],
  home: ['https://www.esa.int/articles/way-back-to-earth'],
  meet: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1965-043A'],
  still: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1964-047A'],
  tli: [`${APOLLO}Apollo_11a_Summary.htm`, `${APOLLO}Apollo_11i_Timeline.htm`],
  apollo13: [`${APOLLO}Apollo_13a_Summary.htm`],
  loi: [`${APOLLO}Apollo_11g_Lunar_Orbit_Phase.htm`],
  eagle: [`${N}history/july-20-1969-one-giant-leap-for-mankind/`, `${APOLLO}Apollo_11a_Summary.htm`],
  hadley: [`${N}history/50-years-ago-apollo-15-on-the-moon-at-hadley-apennine/`],
  mars: [`${S}planetary-science/programs/mars-exploration/mission-timeline/`],
  jezero: [`${S}blogs/perseverance-mars-rover/2021/02/18/perseverance-will-land-on-mars-today/`, 'https://www.jpl.nasa.gov/news/press_kits/mars_2020/landing/quick_facts/'],
  voyager: [`${S}mission/voyager/voyager-2/`],
  cassini: [`${S}missions/cassini/significant-event-report-for-week-ending-722004/`, `${S}saturn/facts/`],
  pluto: [`${N}missions/new-horizons-speeds-up-on-final-approach-to-pluto/`],
};
const LUNAR = 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html';
const ROVERS = 'https://ode.rsl.wustl.edu/mars/pagehelp/Content/Missions_Instruments/Landing_Sites.htm';
/** The coordinates of each real landing place: NASA's list of things on the Moon, NASA's Mars data archive, and papers. */
export const PLACE_SOURCES: Record<string, string> = {
  apollo11: LUNAR, apollo12: LUNAR, apollo14: LUNAR, apollo15: LUNAR, apollo16: LUNAR, apollo17: LUNAR, change3: LUNAR, change4: LUNAR, change6: LUNAR, slim: LUNAR, chandrayaan3: LUNAR,
  change5: 'https://lroc.im-ldi.com/images/1172',
  viking1: ROVERS, viking2: ROVERS, spirit: ROVERS, opportunity: ROVERS, phoenix: ROVERS, curiosity: ROVERS,
  insight: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7583488/',
  perseverance: 'https://www.giss.nasa.gov/tools/mars24/help/landers.html',
  zhurong: 'https://www.nature.com/articles/s41550-021-01519-5',
};
/** Sizes, masses and places of the worlds. */
export const DATA_SOURCES = ['https://ssd.jpl.nasa.gov/planets/phys_par.html', 'https://ssd.jpl.nasa.gov/sats/phys_par/', 'https://ssd.jpl.nasa.gov/planets/approx_pos.html', 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc'];
export const FACT_SOURCES: Record<BodyId, string> = {
  sun: `${S}sun/facts/`,
  mercury: `${S}mercury/facts/`,
  venus: `${S}venus/venus-facts/`,
  earth: `${S}earth/facts/`,
  mars: `${S}image-article/apod-2023-april-4-olympus-mons-largest-volcano-in-the-solar-system/`,
  jupiter: `${S}jupiter/`,
  saturn: `${S}saturn/facts/`,
  uranus: `${S}uranus/facts/`,
  neptune: `${S}neptune/neptune-facts/`,
  pluto: `${S}svs/plutos-heart-a-cosmic-lava-lamp-2/`,
  moon: 'https://www.jpl.nasa.gov/news/saturns-moon-titan-drifting-away-faster-than-previously-thought/',
  io: `${S}jupiter/jupiter-moons/io/facts/`,
  europa: `${S}jupiter/jupiter-moons/europa/europa-facts/`,
  ganymede: `${S}jupiter/jupiter-moons/ganymede/facts/`,
  callisto: `${S}jupiter/jupiter-moons/callisto/facts/`,
  titan: `${S}saturn/moons/titan/facts/`,
  enceladus: `${S}missions/cassini/the-moon-with-the-plume/`,
  triton: `${S}neptune/moons/triton/`,
  charon: `${S}dwarf-planets/pluto/moons/charon/`,
};
