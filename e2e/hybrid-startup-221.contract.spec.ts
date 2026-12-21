import {test,expect} from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/221-hybrid-startup.md
const run=process.env.HYBRID_221==="1"?test:test.skip;
for(const tablet of [false,true]){
  run((tablet?"tablet":"desktop")+" presents real sheets before the fixed cloud",async({browser})=>{
    const page=await browser.newPage({
      viewport:tablet?{width:1366,height:1024}:{width:1440,height:900},
      deviceScaleFactor:2,hasTouch:tablet,isMobile:tablet,
    });
    const errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const w=window as any, proto=WebGL2RenderingContext.prototype;
      const indexed=proto.drawElements,arrays=proto.drawArrays;
      let frame=0,sheetFrame=-1;
      function tick(){frame++;requestAnimationFrame(tick)}
      requestAnimationFrame(tick);
      const log=w.__startup221={sheets:0,firstCloud:null,early:null,frames:[]};
      proto.drawElements=function(mode,count,type,offset){
        indexed.call(this,mode,count,type,offset);
        if(mode===this.TRIANGLES&&count>=1_000_000&&
          (this.canvas as HTMLCanvasElement).matches?.(".sim-view__canvas")){
          log.sheets++;sheetFrame=frame;
        }
      };
      proto.drawArrays=function(mode,first,count){
        arrays.call(this,mode,first,count);
        const c=this.canvas as HTMLCanvasElement;
        if(!c.matches?.(".sim-view__canvas"))return;
        if(mode===this.POINTS&&count>10000&&!log.firstCloud)
          log.firstCloud={frame,at:performance.now(),count};
        if(sheetFrame!==frame||mode!==this.TRIANGLE_STRIP||count!==4||
          log.firstCloud||log.early||this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)!==null)return;
        const pixels=new Uint8Array(512*512*4);
        this.readPixels((this.drawingBufferWidth-512)>>1,(this.drawingBufferHeight-512)>>1,
          512,512,this.RGBA,this.UNSIGNED_BYTE,pixels);
        let lit=0;
        for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]>60&&pixels[i]>40)lit++;
        const sample={frame,at:performance.now(),lit,building:c.dataset.orbit3dBuild};
        log.frames.push(sample);
        if(lit>100&&sample.building==="building")log.early=sample;
      };
    });
    await page.goto("/#/logistic-mandelbrot");
    const canvas=page.locator(".sim-view__canvas");
    await expect(canvas).toHaveAttribute("data-orbit3d-build","complete",{timeout:150000});
    await page.waitForTimeout(400);
    const log=await page.evaluate(()=>(window as any).__startup221);
    console.log("startup",tablet,JSON.stringify(log).slice(0,900));
    expect(errors).toEqual([]);
    await expect(canvas).toHaveAttribute("data-orbit3d-geometry","hybrid");
    await expect(canvas).toHaveAttribute("data-orbit3d-sampler","gpu-sampled");
    expect(log.sheets).toBeGreaterThan(0);
    expect(log.firstCloud?.count).toBeGreaterThan(10000);
    expect(log.early,"sheet pixels during loading before the first large cloud draw").toBeTruthy();
    expect(log.firstCloud.frame).toBeGreaterThan(log.early.frame);
    expect(log.early.at/log.firstCloud.at,"real geometry visible before cloud startup ends").toBeLessThanOrEqual(tablet ? 0.90 : 0.80);
    await page.context().close();
  });
}
// AUTOMETTA-CONTRACT-END
