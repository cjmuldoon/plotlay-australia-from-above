# Australia from above

Every SA2 area in Australia (2,450 of them, mainland and Tasmania) filled with the average colour of its ground, read from the Sentinel-2 cloudless mosaic in autumn, winter, spring and summer 2020. The tropical north is greenest in April, after the wet season: 109 of 121 changing areas there, 98.8% of that land. South of 30°S it is greenest in July, with the winter rain: 499 of 783 changing areas, 76.9% of that land. 1,311 areas, 67.4% of the land, barely changed colour all year. **Live version, with the video:** [getplotlay.com/showcase/australia-from-above](https://www.getplotlay.com/showcase/australia-from-above/)

![Australia in April, July, October and December 2020, each SA2 in the average colour of its ground](visuals/hero_16x9.jpg)

[![Open in Plotlay](https://img.shields.io/badge/Open_in-Plotlay-1d4f91)](https://app.plotlay.io/?example=australia-from-above)

## The four dates

| Season | Mosaic period |
|---|---|
| Autumn | 12 to 21 April 2020 |
| Winter | 12 to 21 July 2020 |
| Spring | 12 to 21 October 2020 |
| Summer | 12 to 21 December 2020 |

## Greenest season of the areas that changed

| Band | Changing areas | April | July | October | December |
|---|---:|---:|---:|---:|---:|
| Tropics (north of 23.44°S) | 121 | 98.8% | 1.2% | 0% | 0% |
| 30°S to 23.44°S | 235 | 83.5% | 16.5% | 0% | 0% |
| South of 30°S | 783 | 17.1% | 76.9% | 5.7% | 0.3% |

Shares are of the land in each band, by ABS area.

The biggest change was Moira (Vic), the irrigated farmland along the Murray: `#51623f` in July, `#c0a58e` in December.

![The Murray and the Snowy Mountains in July](visuals/se-07_16x9.jpg)

![The wheat belt round Merredin in December](visuals/sw-12_16x9.jpg)

## Files

| File | What it holds |
|---|---|
| `data/colours_sa2.csv` | One row an SA2 and date: code, name, state, area (km²), date, colour (hex), red, green, blue, cells read |
| `data/sa2_points.csv` | A label point inside each SA2 (longitude, latitude), for the latitude bands |
| `data/numbers.json` | Every figure quoted above |
| `scripts/numbers.py` | Recomputes `numbers.json` from the two CSVs (Python standard library only) |
| `scripts/build_example.mjs` | Builds the Plotlay example, the numbers, the map pictures and the video frames, run inside the Plotlay source |
| `visuals/` | The map pictures, the videos, the app's Colour from imagery dialog and a 4:5 summary |

The CSVs load as they are in Power BI, Excel and Python. Join `colours_sa2.csv` to the ABS SA2 boundaries on `sa2_code`.

## Method

- Each SA2's colour is the mean of the mosaic's true-colour cells inside it, read at about 1.92 km per cell for the whole country.
- Green share is green / (red + green + blue), the green chromatic coordinate used by phenology cameras.
- An area barely changed when its green share moved by less than 1 point across the four dates. Its greenest season is the date with the highest green share.
- Colour range (for the biggest change) is the largest CIE76 difference between any two of the four colours.

## Read it carefully

- Each date is a mosaic of the clearest pixels over about 10 days, not one photo. The mosaic removes cloud, not smoke or haze.
- The colour is an average over the whole area. A large SA2 mixes many kinds of ground into one colour.
- Green share is a rough guide to how green the ground looks, not a measure of plant growth. The 1 point cut-off is our choice.
- One year only: 2020 followed drought in much of the east.

## Sources and licences

- Imagery: contains modified Copernicus Sentinel data 2020 processed by Sentinel Hub. Sentinel-2 L2A 120 m cloudless mosaic by Sinergise, Registry of Open Data on AWS, CC BY 4.0.
- Boundaries and areas: based on ABS data, Australian Statistical Geography Standard (ASGS) Edition 3, © Commonwealth of Australia, CC BY 4.0.

The tables are CC BY 4.0 (credit the sources above and Plotlay). The scripts are MIT. The pictures and videos are CC BY 4.0, Plotlay. Independent work, not endorsed by the ABS, the European Commission, ESA or Sinergise.
