// Núcleo para o navegador: motor + catálogo + idiomas (ES modules) expostos como globais,
// que é como a interface (script clássico em src/ui/) e os roteiros de QA os usam.
import Catalogo from "../../../../packages/engine/src/catalog.js";
import Motor3 from "../../../../packages/engine/src/engine.js";
import I18n from "../../../../packages/i18n/src/i18n.js";
Object.assign(globalThis, { Catalogo, Motor3, I18n });
import * as Calc9dContrib from "../contrib/contrib.js";
globalThis.Calc9dContrib = Calc9dContrib;
