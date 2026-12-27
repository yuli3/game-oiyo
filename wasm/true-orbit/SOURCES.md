# 실측 우주(True Orbit) 자료 출처

`public/games/true-orbit/`의 지도와 숫자가 어디서 왔고 무엇을 바꿨는지 적는다. NASA·USGS 자료는 미국 정부 저작물로 퍼블릭 도메인이다.

## 표면 지도 — USGS Astrogeology (`https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/<파일>`)

| 우리 파일 | 원본 |
|---|---|
| moon.webp | Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif |
| moon_n.webp, moon_dem.bin, apollo11.bin, apollo15.bin, tycho.bin | Lunar_LRO_LOLA_Global_LDEM_118m_Mar2014.tif |
| mars.webp | Mars_Viking_ClrMosaic_global_925m.tif |
| mars_n.webp, mars_dem.bin, jezero.bin, gale.bin | Mars_MGS_MOLA_DEM_mosaic_global_463m.tif |
| mercury.webp / mercury_n.webp | Mercury_MESSENGER_ClrMosaic_global_665m_v3.tif / Mercury_Messenger_USGS_DEM_Global_665m_v2.tif |
| io.webp | Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif |
| europa.webp | Europa_Voyager_GalileoSSI_global_mosaic_500m.tif |
| ganymede.webp | Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif |
| callisto.webp | Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif |
| enceladus.webp | Enceladus_Cassini_mosaic_global_110m.tif |
| titan.webp | Titan_ISS_P19658_Mosaic_Global_4km.tif |
| triton.webp | Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif |
| pluto.webp / pluto_n.webp | Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif / Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif |
| charon.webp | Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif |

처리: 줄여서 받고, 빈 곳은 가까운 값으로 채우고, 밝기를 펴고, 흑백 지도에는 그 천체의 알려진 색을 옅게 입혔다. `_n`은 높이 자료에서 구한 기울기, `.bin`은 16비트 높이를 gzip으로 묶은 것이다.

## 지구·목성·은하수 — NASA (science.nasa.gov)

| 우리 파일 | 원본과 크레딧 |
|---|---|
| earth_day.webp | Blue Marble: Next Generation (2004-12, topography and bathymetry). NASA Earth Observatory, Reto Stöckli |
| earth_clouds.webp | Blue Marble: Clouds. NASA Goddard Space Flight Center Image by Reto Stöckli; enhancements by Robert Simmon |
| earth_night.webp | Black Marble 2016. NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC |
| jupiter.webp | PIA07782, Cassini's Best Maps of Jupiter. NASA/JPL/Space Science Institute |
| milkyway.webp | Deep Star Maps 2020 (SVS 4851). NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC |

금성·토성·천왕성·해왕성과 고리는 사진 지도가 아니라 셰이더로 그린다.

## 별과 숫자

- `stars.bin`: d3-celestial(Olaf Frohn, BSD-3-Clause, https://github.com/ofrohn/d3-celestial)의 Hipparcos 기반 별 목록에서 자리·등급·색만 뽑았다.
- 달 자리: Meeus, *Astronomical Algorithms* 47장(ELP-2000/82)의 큰 항. 다른 행성의 위성은 원 궤도로 보아 JPL Horizons와 견주면 타이탄 5.4도, 엔셀라두스 4.5도, 나머지는 3도 안에서 어긋난다.
- 트리톤 자리: NASA NAIF `pck00011.tpc`의 IAU 값과 주기 항. 천체 크기와 질량: JPL SSD.
- 행성 자리: JPL, *Approximate Positions of the Planets* (E. M. Standish), 1800~2050년 표.

## 역사 이야기와 행성 사실

임무마다 붙는 「실제로는」과 행성 한 줄 설명은 NASA·ESA 원문을 2026-12-26에 대조했다. 주소는 `src/components/games/true-orbit/sources.ts`에 있고 게임 아래 「숫자와 이야기의 출처」로도 보인다.

착륙 자리 21곳의 좌표는 NASA NSSDC(달), PDS 화성 자료실·NASA GISS(화성), LROC(창어 5호), 논문 두 편(인사이트 PMC7583488, 주룽 s41550-021-01519-5)에서 2026-12-26에 읽었다. 곳마다의 주소는 같은 파일의 `PLACE_SOURCES`에 있다.

## 지어낸 것

지도 간격(달 118 m, 화성 463 m)보다 작은 구덩이·돌·모래결·암반 무늬는 정해진 난수로 만든다. 실제 그 자리에 있는 돌이 아니다.


점화 눈금도 게임을 위한 것이다. 계획한 속도는 진짜 값이지만, 몇 초 만에 차는 눈금과 끄는 때의 어긋남은 손맛에 맞춰 정했다.

## 화면 그림

첫 화면 그림(`title.webp`, `title-tall.webp`)과 대표 그림(`true-orbit-keyart.webp`)은 모두 이 게임이 직접 그린 장면을 찍은 것이다. AI 그림이나 남의 사진은 쓰지 않았다.
