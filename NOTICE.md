# Asset terms and credits

The [MIT license](LICENSE) applies to the original source code, tests and tools in this repository.
The game is an adaptation of the Ramayana. The challenges and their rules are creative interpretations.

## Game assets

The code license excludes artwork, models, textures, audio, video, screenshots, logos and media embedded in HTML files.
The game includes these files so you can build and play it locally.
For original game media, please ask the creator before you redistribute the files or use them in another project.
Third-party assets keep their own terms, including the public-domain dedications below.

The chapter covers and the gameplay preview come from the game cameras.
OpenAI Image Generation supplied concept art, skies and surface textures. Sound supplied the score, ambience and effects.
The SRiVec Labs and Niji Diary marks identify their respective products. No trademark rights are granted.

## Models, landscapes and light

| Source | Contribution |
| --- | --- |
| [Blender Studio Human Base Meshes 1.4.1](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip) | Dan Ulrich’s anatomical base mesh, supplied under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). |
| [Poly Haven](https://polyhaven.com/license) | The [asset list](src/credits/materials.ts) gives the names and artists for the 31 CC0 models, materials and light sources. |
| [ambientCG](https://ambientcg.com/view?id=Metal048C) | Metal 048 C supplies surface detail under [CC0](https://docs.ambientcg.com/license/). |
| [NASA CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/) | Lunar color map by Ernie Wright, NASA Goddard, the Lunar Reconnaissance Orbiter mission and the LROC team. |
| [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Mountain elevation data. SRTM data courtesy of the U.S. Geological Survey. |

## Software and fonts

The build includes full notices under **Credits → Artists, sources & licenses → Software and font notices**.
The [build configuration](vite.config.ts) reads the notices from the installed packages and the two decoder licenses below.

- [Three.js](https://github.com/mrdoob/three/blob/r180/LICENSE) uses the MIT license.
- [meshoptimizer](tools/setu/meshoptimizer.LICENSE) by Arseny Kapoulkine and [fflate](tools/fflate.LICENSE) by Arjun Barrett use the MIT license.
- Cinzel and Cinzel Decorative, Lato and Noto Serif Devanagari use the SIL Open Font License.
  The Fontsource packages contain the attribution and license texts.
