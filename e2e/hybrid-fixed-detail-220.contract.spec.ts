import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { decodePng } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/220-hybrid-fixed-detail.md
const run = process.env.HYBRID_220 === "1" ? test : test.skip;
const directory = "docs/plans/assets/2026-12-21-hybrid-detail";
const poses = [
  ["loop", 3.6, -.27, .35, [(-.84068+.5)*.78,-1.023*.56,.19922*.85],1325,745],
  ["fork", 2.75, .15, .35, [(-1.23047+.5)*.78,.359*.56,.11068*.85],1325,745],
  ["row", 2.4634733458407476,.4353309628405998,.842740681177343,[-.3764689936574215,.2706979392474694,-.14159986450679532],1135,555],
  ["tower",2.4634733458407476,.4353309628405998,.4625058920399318,[.08108578614756949,-.053903696295158135,.033126620220378225],1245,70],
] as const;

for (const tablet of [false,true]) {
  run(tablet ? "tablet hybrid geometry" : "desktop hybrid geometry, roots, leaves and camera return", async ({browser},info)=>{
    const page = await browser.newPage({
      viewport: tablet ? {width:1366,height:1024} : {width:1440,height:900},
      deviceScaleFactor:2, hasTouch:tablet, isMobile:tablet,
    });
    const errors:string[]=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.addInitScript(()=>{
      localStorage.setItem("el:values:logistic-mandelbrot",JSON.stringify({
        __format:2, autoRotate:false,continuousSpin:false,cascadeReveal:false,
        realAxisSweep:false,cycleSpeed:0,geometryMode:"hybrid",
      }));
    });
    // Only the test page has a handle to the existing private camera.
    await page.route(/\/src\/app\/webglRenderer\.ts(\?.*)?$/,async route=>{
      const response=await route.fetch();
      const source=await response.text();
      const tag="canvas.dataset.orbit3dCameraDistance = String(this.orbit3d.cameraReadout.distance);";
      const body=source.replace(tag,tag+" window.__camera220 = this.orbit3d;");
      await route.fulfill({response,body,headers:{...response.headers(),"content-length":String(Buffer.byteLength(body))}});
    });
    await page.goto("/#/logistic-mandelbrot");
    const canvas=page.locator(".sim-view__canvas");
    await expect(canvas).toHaveAttribute("data-orbit3d-build","complete",{timeout:150_000});
    const read=()=>canvas.evaluate(e=>({...e.dataset}));
    const d=await read();
    console.log("layout",tablet,d.orbit3dPoints,d.orbit3dTriangles,d.orbit3dHybridDrawnPoints);
    expect(d.orbit3dGeometry).toBe("hybrid");
    expect(d.orbit3dSampler).toBe("gpu-sampled");
    expect.soft(Number(d.orbit3dTriangles),"parent mesh plus 40 bulbs").toBe(tablet?850046:1088185);
    expect.soft(Number(d.orbit3dHybridDrawnPoints),"positive weights").toBe(tablet?1293315:8408892);
    expect.soft(Number(d.orbit3dPoints)).toBeGreaterThanOrEqual(tablet?1293315:8408892);
    expect.soft(Number(d.orbit3dPoints)).toBeLessThanOrEqual(tablet?1319912:8553376);
    if (!tablet) {
      await page.evaluate(()=>{
        const w=window as any, o=w.__camera220;
        w.__same220=([o.pointVao,o.detailVao,o.pointBuffer,o.detailBuffers.positions]);
      });
      for(const [name,azimuth,elevation,distance,target,x,y] of [...poses,poses[0]]){
        await page.evaluate(cam=>{
          const o=(window as any).__camera220;
          o.camera=cam; o.manualCameraDistance=true;
        },{azimuth,elevation,distance,target});
        await expect(canvas).toHaveAttribute("data-orbit3d-camera-distance",String(distance));
        await expect(canvas).toHaveAttribute("data-orbit3d-boundary-detail-opacity","1");
        const shot=decodePng(await canvas.screenshot({path:info.outputPath(name+".png")}));
        const ref=decodePng(readFileSync(directory+"/"+name+"-target.png"));
        expect([shot.width,shot.height]).toEqual([2880,1800]);
        expect(ref.width*ref.height).toBeGreaterThan(70000);
        let sum=0;
        for(let r=0;r<ref.height;r++)for(let c=0;c<ref.width;c++)for(let k=0;k<3;k++){
          sum+=Math.abs(shot.rgba[((y+r)*shot.width+x+c)*4+k]-ref.rgba[(r*ref.width+c)*4+k]);
        }
        const mae=sum/(3*ref.width*ref.height);
        console.log(name,distance,mae);
        expect.soft(mae,name+" mean absolute channel error").toBeLessThan(.30);
        expect((await read()).orbit3dPoints).toBe(d.orbit3dPoints);
      }
      await canvas.dblclick({position:{x:700,y:450}});
      await expect(canvas).toHaveAttribute("data-orbit3d-boundary-detail-opacity","0");
      expect(await page.evaluate(()=>{
        const w=window as any,o=w.__camera220;
        return [o.pointVao,o.detailVao,o.pointBuffer,o.detailBuffers.positions]
          .every((obj,i)=>!!obj&&obj===w.__same220[i]);
      }),"fixed buffers across camera moves").toBe(true);
    }
    expect(errors).toEqual([]);
    await page.context().close();
  });
}
// AUTOMETTA-CONTRACT-END
