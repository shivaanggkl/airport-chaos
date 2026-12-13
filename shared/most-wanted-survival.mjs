import { cityDisplayNames } from './city-display-names.mjs';

export function mostWantedIntroText(elapsed) {
  return elapsed<3000?'YOU ARE MOST WANTED!':elapsed<6000?`Hunters are coming for you in ${cityDisplayNames.dallas}!`:elapsed<9000?'Two dangerous aircraft are tracking you!':'SURVIVE FOR 2 MINUTES!';
}
