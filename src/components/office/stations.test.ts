// node src/components/office/stations.test.ts
import { STATIONS, journey, scrolled, stepOf } from "./stations.ts";
import { DOCK, WINDOW, dockAt, dockX, genie } from "./genie.ts";

const check = (name: string, got: number, want: number) => {
  if (Math.abs(got - want) > 1e-9) throw new Error(`${name}: ${got} != ${want}`);
};

check("topo da página", journey([1000, 2000, 3000], 1000), 0);
check("clique no menu para na estação", journey([80, 1080, 2080], 1000), 1);
check("meio do caminho", journey([540, 1540, 2540], 1000), 0.5);
check("fim da página", journey([-9000, -500, 0], 1000), 3);
check("seção atual já passou, próxima fora da tela", journey([-400, 1200], 1000), 1);
check("uma estação por seção + hero", STATIONS.length, 6);
check("seção sticky pela metade", scrolled(-1000, 3000, 1000), 0.5);
check("seção menor que a tela não divide por zero", scrolled(-10, 900, 1000), 0);
check("primeiro projeto", stepOf(0, 8), 0);
check("quinto projeto", stepOf(0.5, 8), 4);
check("fim da seção não passa do último", stepOf(1, 8), 7);

const corner = [WINDOW.w / 2, WINDOW.y + WINDOW.h / 2] as const;
check("janela aberta não deforma (x)", genie(...corner, 0, 0.09)[0], corner[0]);
check("janela aberta não deforma (y)", genie(...corner, 0, 0.09)[1], corner[1]);
check("minimizada cabe no ícone", genie(...corner, 1, 0.09)[0], 0.09 + DOCK.icon / 2);
check("minimizada desce até o Dock", genie(...corner, 1, 0.09)[1], DOCK.y);
check("clique no terceiro ícone do Dock", dockAt(dockX(2, 7), DOCK.y, 7), 2);
check("clique ao lado do Dock não abre nada", dockAt(dockX(7, 7), DOCK.y, 7), -1);
check("clique na janela não conta como Dock", dockAt(0, WINDOW.y, 7), -1);
console.log("ok");
