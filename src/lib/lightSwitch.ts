export const lightSwitch: {
  /** Pede a troca de tema ao boneco. Sem escritório na tela fica null e o botão troca direto. */
  press: (() => void) | null;
  /** Onde ele está enquanto cuida da luz: a câmera acompanha. */
  focus: { x: number; z: number } | null;
} = { press: null, focus: null };
