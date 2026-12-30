// Optional software-rendering mode for collecting pictures. Keep all game
// frames and XR camera updates, but rasterize only requested screenshots.
// The normal test run draws every frame.
export async function captureOnDemand(page) {
  await page.evaluate(() => {
    const r = __dusk.game.renderer, draw = r.render.bind(r);
    r.render = (scene, camera) => {
      if (!r.xr.isPresenting) return draw(scene, camera);
      if (window.takePicture) {
        draw(scene, camera);
        const image = r.domElement.toDataURL('image/jpeg', .91);
        window.takePicture(image);
        window.takePicture = null;
      } else {
        scene.updateMatrixWorld();
        r.xr.updateCamera(camera);
      }
    };
  });
}

export async function capture(page) {
  const data = await page.evaluate(() => __dusk.game.renderer.xr.isPresenting ?
    new Promise(resolve => { window.takePicture = resolve; }) : null);
  return data ? Buffer.from(data.split(',')[1], 'base64') : page.screenshot({type:'jpeg',quality:85,timeout:120000});
}
