import { useAppStore } from "./appStore";

let timer: number | undefined;

export function startRoofSimulator() {
  if (timer) return;

  timer = window.setInterval(() => {
    const store = useAppStore.getState();

    let pos = store.roof.position;

    if (store.roof.direction === "opening") pos += 1;
    if (store.roof.direction === "closing") pos -= 1;

    pos = Math.max(0, Math.min(100, pos));

    store.setRoofPosition(pos);

    if (pos === 0 || pos === 100) {
      store.sendRoofCommand({ type: "stop" });
    }
  }, 40);
}
