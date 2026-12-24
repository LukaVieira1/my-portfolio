import { Block, Cushion, Rod } from "./Block";
import { MAT } from "./kit";

/** Cadeira giratória com a frente em +z. `mesh` = tela com apoio de cabeça; senão, presidente em couro. */
export function Chair({ mesh = false }: { mesh?: boolean }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 5, 0]}>
          <Block s={[0.035, 0.028, 0.29]} position={[0, 0.085, 0.155]} rotation={[0.09, 0, 0]} r={0.01} m={MAT.chrome} />
          <Rod a={0.028} h={0.045} position={[0, 0.029, 0.295]} rotation={[0, 0, Math.PI / 2]} m={MAT.black} />
        </group>
      ))}
      <Rod a={0.026} h={0.3} position={[0, 0.25, 0]} m={MAT.chrome} />
      <Cushion s={[0.5, 0.075, 0.48]} position={[0, 0.435, 0.02]} r={0.034} puff={0.014} m={mesh ? MAT.black : MAT.leather} />
      {[-0.29, 0.29].map((x) => (
        <group key={x} position={[x, 0, 0.02]}>
          <Block s={[0.03, 0.24, 0.05]} position={[0, 0.54, -0.02]} m={mesh ? MAT.plastic : MAT.chrome} />
          <Block s={[0.075, 0.03, 0.24]} position={[0, 0.665, 0]} r={0.013} m={MAT.black} />
          <Block s={[0.1, 0.025, 0.05]} position={[x > 0 ? -0.05 : 0.05, 0.42, -0.02]} m={MAT.black} />
        </group>
      ))}
      <group position={[0, 0.47, -0.24]} rotation={[-0.13, 0, 0]}>
        {mesh ? (
          <>
            <Block s={[0.42, 0.5, 0.012]} position={[0, 0.31, 0]} m={MAT.mesh} />
            {[-0.215, 0.215].map((x) => (
              <Block key={x} s={[0.032, 0.54, 0.035]} position={[x, 0.31, 0]} r={0.014} m={MAT.black} />
            ))}
            {[0.05, 0.58].map((y) => (
              <Block key={y} s={[0.45, 0.035, 0.035]} position={[0, y, 0]} r={0.014} m={MAT.black} />
            ))}
            <Block s={[0.4, 0.045, 0.04]} position={[0, 0.2, -0.035]} r={0.015} m={MAT.plastic} />
            <Block s={[0.05, 0.6, 0.03]} position={[0, 0.3, -0.055]} r={0.012} m={MAT.plastic} />
            <Block s={[0.29, 0.15, 0.045]} position={[0, 0.72, -0.01]} r={0.02} m={MAT.black} />
          </>
        ) : (
          <>
            <Cushion s={[0.5, 0.06, 0.68]} position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} r={0.028} puff={0.014} m={MAT.leather} />
            <Cushion s={[0.42, 0.05, 0.2]} position={[0, 0.57, 0.03]} rotation={[Math.PI / 2, 0, 0]} r={0.022} puff={0.014} m={MAT.leather} />
          </>
        )}
      </group>
    </>
  );
}
