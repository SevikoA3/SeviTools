import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const image = execFileSync("python3", [
  "-c",
  "from PIL import Image; import sys; Image.new('RGB', (80, 40), '#e02040').save(sys.stdout.buffer, 'PNG')",
]);

async function download(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  return (await (await pending).path())!;
}

test("Image Resizer exports exact dimensions at 50 percent", async ({
  page,
}) => {
  await page.goto("/#resize-image");
  await page.getByLabel("Choose local file").setInputFiles({
    name: "red.png",
    mimeType: "image/png",
    buffer: image,
  });
  await page.getByLabel("Resize by").selectOption("percentage");
  await page.getByLabel("Scale (%)").fill("50");
  await page.getByRole("button", { name: "Resize image", exact: true }).click();
  const file = await download(page, "Download resized image");
  const actual = execFileSync(
    "python3",
    [
      "-c",
      "from PIL import Image; import sys; im=Image.open(sys.argv[1]); print(im.size, im.getpixel((10, 10)))",
      file,
    ],
    { encoding: "utf8" },
  );
  expect(actual.trim()).toBe("(40, 20) (224, 32, 64, 255)");
});

test("JPEG cleaner removes GPS-bearing EXIF and XMP while preserving orientation", async ({
  page,
}) => {
  const buffer = execFileSync("python3", [
    "-c",
    [
      "from PIL import Image, ImageCms, TiffImagePlugin",
      "import sys,io",
      "out=io.BytesIO()",
      "photo=Image.new('RGB',(80,40),'#e02040')",
      "exif=Image.Exif(); exif[274]=6",
      "r=TiffImagePlugin.IFDRational",
      "exif[34853]={1:'N',2:(r(40),r(10),r(30)),3:'E',4:(r(110),r(20),r(30))}",
      "icc=ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()",
      "photo.save(out,'JPEG',exif=exif,icc_profile=icc)",
      "xmp=b'http://ns.adobe.com/xap/1.0/\\x00<x exif:GPSLatitude=\"40,10N\"/>'",
      "data=out.getvalue(); sys.stdout.buffer.write(data[:2]+b'\\xff\\xe1'+(len(xmp)+2).to_bytes(2,'big')+xmp+data[2:])",
    ].join("\n"),
  ]);
  await page.goto("/#jpeg-metadata");
  await page.getByLabel("Choose local file").setInputFiles({
    name: "location.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await expect(page.getByText("EXIF GPS data detected")).toBeVisible();
  await expect(page.getByText(/GPSLatitude/)).toBeVisible();
  const file = await download(page, "Download cleaned JPEG");
  expect(readFileSync(file).includes(Buffer.from("GPSLatitude"))).toBe(false);
  const actual = execFileSync(
    "python3",
    [
      "-c",
      "from PIL import Image,ImageOps; import sys; im=Image.open(sys.argv[1]); print(im.getexif().get(34853), ImageOps.exif_transpose(im).size, bool(im.info.get('icc_profile')))",
      file,
    ],
    { encoding: "utf8" },
  );
  expect(actual.trim()).toBe("None (40, 80) True");
});

test("Video Contact Sheet labels sampled frames in chronological order", async ({
  page,
}) => {
  const buffer = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=red:s=160x90:r=4:d=1[r];color=lime:s=160x90:r=4:d=1[g];color=blue:s=160x90:r=4:d=1[b];[r][g][b]concat=n=3:v=1:a=0",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-g",
    "1",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  await page.goto("/#video-contact-sheet");
  await page.getByLabel("Choose local file").setInputFiles({
    name: "colors.mp4",
    mimeType: "video/mp4",
    buffer,
  });
  await page.getByLabel("Number of frames").selectOption("6");
  await page.getByRole("button", { name: "Create contact sheet" }).click();
  const file = await download(page, "Download contact sheet");
  const actual = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        [
          "from PIL import Image",
          "import json,sys",
          "im=Image.open(sys.argv[1]).convert('RGB')",
          "positions=[(j%3*240,j//3*157) for j in range(6)]",
          "colors=[im.getpixel((x+120,y+65)) for x,y in positions]",
          "labels=[sum(min(p)>200 for p in im.crop((x,y+135,x+90,y+157)).getdata()) for x,y in positions]",
          "print(json.dumps([im.size,colors,labels]))",
        ].join("\n"),
        file,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(actual[0]).toEqual([720, 314]);
  for (const [index, pixel] of (actual[1] as number[][]).entries()) {
    const expected = Math.floor(index / 2);
    expect(pixel[expected]).toBeGreaterThan(195);
    expect(
      pixel
        .filter((_, channel) => channel !== expected)
        .every((value) => value < 50),
    ).toBe(true);
  }
  expect((actual[2] as number[]).every((labelPixels) => labelPixels > 10)).toBe(
    true,
  );
});

test("Audio Peak Normalizer reaches -6 dBFS with matching duration and stereo balance", async ({
  page,
}) => {
  const buffer = execFileSync("python3", [
    "-c",
    "import io,math,struct,sys,wave; b=io.BytesIO(); w=wave.open(b,'wb'); w.setparams((2,2,8000,0,'NONE','')); w.writeframes(b''.join(struct.pack('<hh',int(4000*math.sin(i*math.pi/8)),int(2000*math.sin(i*math.pi/8))) for i in range(8000))); w.close(); sys.stdout.buffer.write(b.getvalue())",
  ]);
  await page.goto("/#audio-normalize");
  await page.getByLabel("Choose local file").setInputFiles({
    name: "quiet.wav",
    mimeType: "audio/wav",
    buffer,
  });
  await page.getByLabel("Target peak (dBFS)").fill("-6");
  await page.getByRole("button", { name: "Normalize audio" }).click();
  const file = await download(page, "Download normalized WAV");
  const result = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        "import json,struct,sys,wave; w=wave.open(sys.argv[1]); x=list(struct.iter_unpack('<hh', w.readframes(w.getnframes()))); print(json.dumps([w.getnframes()/w.getframerate(), max(abs(a) for a,b in x), max(abs(b) for a,b in x)]))",
        file,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(result[0]).toBe(1);
  expect(result[1] / 32767).toBeCloseTo(0.5012, 3);
  expect(result[2] / result[1]).toBeCloseTo(0.5, 3);
});

test("Image Color Palette copies the exact dominant color by keyboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/#image-palette");
  await page.getByLabel("Choose local file").setInputFiles({
    name: "red.png",
    mimeType: "image/png",
    buffer: image,
  });
  await page.getByRole("button", { name: "Copy #E02040" }).press("Enter");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "#E02040",
  );
});

test("image tools reopen offline and render usable narrow layouts", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  for (const [route, title] of [
    ["resize-image", "Image resizer"],
    ["jpeg-metadata", "JPEG metadata inspector"],
    ["video-contact-sheet", "Video contact sheet"],
    ["audio-normalize", "Audio peak normalizer"],
    ["image-palette", "Image color palette"],
  ]) {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/#${route}`);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      const choose = page.getByRole("button", {
        name: "Choose file",
        exact: true,
      });
      expect((await choose.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
    }
  }
  await page.getByLabel("Choose local file").setInputFiles({
    name: "red.png",
    mimeType: "image/png",
    buffer: image,
  });
  await expect(
    page.getByRole("button", { name: "Copy #E02040" }),
  ).toBeVisible();
  await page.screenshot({
    path: "validation/tool-palette-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.getByRole("button", { name: "Copy #E02040" })).toHaveCSS(
    "background-color",
    "rgb(22, 26, 32)",
  );
  await page.screenshot({
    path: "validation/tool-palette-mobile-dark.png",
    fullPage: true,
  });
});

test("palette reports a fully transparent image without inventing a color", async ({
  page,
}) => {
  const buffer = execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; Image.new('RGBA',(16,16),(255,0,0,0)).save(sys.stdout.buffer,'PNG')",
  ]);
  await page.goto("/#image-palette");
  await page
    .getByLabel("Choose local file")
    .setInputFiles({ name: "invisible.png", mimeType: "image/png", buffer });
  await expect(
    page.getByText("The image has no visible pixels."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Copy #/ })).toHaveCount(0);
});

test("normalizing silence preserves zero samples", async ({ page }) => {
  const buffer = execFileSync("python3", [
    "-c",
    "import io,wave,sys; b=io.BytesIO(); w=wave.open(b,'wb'); w.setparams((1,2,8000,0,'NONE','')); w.writeframes(bytes(16000)); w.close(); sys.stdout.buffer.write(b.getvalue())",
  ]);
  await page.goto("/#audio-normalize");
  await page
    .getByLabel("Choose local file")
    .setInputFiles({ name: "silence.wav", mimeType: "audio/wav", buffer });
  await page.getByRole("button", { name: "Normalize audio" }).click();
  const file = await download(page, "Download normalized WAV");
  const energy = execFileSync(
    "python3",
    [
      "-c",
      "import sys,wave; w=wave.open(sys.argv[1]); print(w.getnframes(), sum(w.readframes(w.getnframes())))",
      file,
    ],
    { encoding: "utf8" },
  );
  expect(energy.trim()).toBe("8000 0");
});
