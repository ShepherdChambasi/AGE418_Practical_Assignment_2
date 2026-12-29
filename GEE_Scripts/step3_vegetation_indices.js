// AGE 418 PA2 - STEP 3: Sentinel-2 vegetation indices (8) and Sentinel-1 radar

var project = 'projects/shepherd-assg-02/assets/';

// DAKAWA FARMS
var farm1 = ee.FeatureCollection(project + 'FARM_1_DAKAWA');
var farm2 = ee.FeatureCollection(project + 'FARM_2_DAKAWA');

// MKINDO FARMS
var farm3 = ee.FeatureCollection(project + 'FARM_1_MKINDO');
var farm4 = ee.FeatureCollection(project + 'FARM_2_MKINDO');

// MTIBWA FARMS
var farm5 = ee.FeatureCollection(project + 'FARM_1_MTWIBA');
var farm6 = ee.FeatureCollection(project + 'FARM_2_MTWIBA');

var FARM_LIST = [ [farm1, 'FARM_1_DAKAWA', 'Dakawa'], 
                  [farm2, 'FARM_2_DAKAWA', 'Dakawa'], 
                  [farm3, 'FARM_1_MKINDO', 'Mkindo'],
                  [farm4, 'FARM_2_MKINDO', 'Mkindo'],
                  [farm5, 'FARM_1_MTWIBA', 'Mtwiba'],
                  [farm6, 'FARM_2_MTWIBA', 'Mtwiba']
];
var farms = ee.FeatureCollection(FARM_LIST.map(function(x) {
  return ee.Feature(x[0].geometry(), {Farm_ID: x[1], Ward: x[2]});
}));
// 10 m inward buffer reduces mixed boundary pixels
var plots = farms.map(function(f) { return f.setGeometry(f.geometry().buffer(-10, 1)); });
var area = farms.geometry().bounds().buffer(300).bounds();

// ===== 2. SETTINGS =====
var NAMES = ['NDVI', 'EVI', 'SAVI', 'MSAVI', 'GNDVI', 'NDRE', 'CIre', 'NDMI'];
var CS_MIN = 0.60;     // Cloud Score+ threshold (cloud and shadow mask)
var MIN_VALID = 0.5;   // use a value only if >= 50% of farm pixels are clear
var STEP = 10;         // composite length, days
var YEARS = [2021, 2022, 2023, 2024, 2025];
// Vegetation windows (end exclusive): they run past the rains to capture crop growth
var SEASONS = [{name: 'Masika', m0: 3,  m1: 7},    // March - June
               {name: 'Vuli',   m0: 10, m1: 14}];  // October - January

// ===== 3. SENTINEL-2, CLOUD MASK AND INDICES =====
function addIndices(img) {
  var r = img.select(['B2','B3','B4','B5','B8','B8A','B11']).divide(10000);
  var B2 = r.select('B2'), B3 = r.select('B3'), B4 = r.select('B4'), B5 = r.select('B5'),
      B8 = r.select('B8'), B8A = r.select('B8A'), B11 = r.select('B11');
  var ndvi = B8.subtract(B4).divide(B8.add(B4));
  var evi = B8.subtract(B4).multiply(2.5)
    .divide(B8.add(B4.multiply(6)).subtract(B2.multiply(7.5)).add(1));
  var savi = B8.subtract(B4).multiply(1.5).divide(B8.add(B4).add(0.5));
  var t = B8.multiply(2).add(1);
  var msavi = t.subtract(t.pow(2).subtract(B8.subtract(B4).multiply(8)).sqrt()).divide(2);
  var gndvi = B8.subtract(B3).divide(B8.add(B3));
  var ndre = B8A.subtract(B5).divide(B8A.add(B5));
  var cire = B8A.divide(B5).subtract(1);
  var ndmi = B8.subtract(B11).divide(B8.add(B11));
  return ee.Image.cat([ndvi, evi, savi, msavi, gndvi, ndre, cire, ndmi])
    .rename(NAMES).toFloat()
    .updateMask(img.select('cs_cdf').gte(CS_MIN))
    .set('system:time_start', img.get('system:time_start'));
}
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(area).filterDate('2021-01-01', '2026-02-01')
  .linkCollection(ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED'), ['cs_cdf'])
  .map(addIndices);   // indices are calculated BEFORE compositing
print('Sentinel-2 scenes used:', s2.size());

// ===== 4. 10-DAY COMPOSITES =====
var DAY = 86400000;
var empty = ee.Image.constant([0, 0, 0, 0, 0, 0, 0, 0]).rename(NAMES).toFloat()
  .updateMask(ee.Image(0));
function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
function periods(from, to) {
  var list = [];
  for (var t = from; t < to; t += STEP * DAY) {
    list.push([t, Math.min(t + STEP * DAY, to)]);
  }
  return list;
}
function composite(p) {
  return s2.filterDate(iso(p[0]), iso(p[1]))
    .merge(ee.ImageCollection([empty])).median()
    .set({'system:time_start': p[0], date: iso(p[0])});
}
// adds 'valid' = fraction of clear pixels after farm averaging
function withValid(img) {
  return img.addBands(img.select('NDVI').mask().gt(0).unmask(0).rename('valid'));
}
var ALL = periods(Date.UTC(2021, 0, 1), Date.UTC(2026, 1, 1));
var composites = ee.ImageCollection(ALL.map(composite));

// ===== 5. FARM TIME SERIES TABLE =====
var series = ee.FeatureCollection(ALL.map(function(p) {
  return withValid(composite(p)).reduceRegions({
    collection: plots, reducer: ee.Reducer.mean(), scale: 10, crs: 'EPSG:32737'
  }).map(function(f) {
    var scenes = s2.filterDate(iso(p[0]), iso(p[1])).aggregate_count('system:time_start');
    return f.set({date: iso(p[0]), end_date: iso(p[1] - DAY), n_scenes: scenes,
      flag: ee.Algorithms.If(ee.Number(scenes).eq(0), 'NO_IMAGE',
        ee.Algorithms.If(ee.Number(f.get('valid')).gte(MIN_VALID), 'OK', 'CLOUD_CONTAMINATED'))});
  });
})).flatten();

// Pixel count per farm (check that small polygons have enough pixels)
var pixels = ee.Image.constant(1).rename('pixels').reduceRegions({
  collection: plots, reducer: ee.Reducer.count().setOutputs(['pixels_10m']),
  scale: 10, crs: 'EPSG:32737'});
print('10 m pixels per farm:', pixels.reduceColumns(
  ee.Reducer.toList(2), ['Farm_ID', 'pixels_10m']).get('list'));

// ===== 6. SEASONAL STATISTICS: mean, peak, peak date =====
var seasonal = ee.FeatureCollection([]);
YEARS.forEach(function(year) {
  SEASONS.forEach(function(s) {
    var start = Date.UTC(year, s.m0 - 1, 1), end = Date.UTC(year, s.m1 - 1, 1);
    var list = periods(start, end);
    var images = list.map(function(p, k) {
      var img = withValid(composite(p));
      return img.rename(NAMES.concat(['valid']).map(function(n) { return n + '_' + k; }));
    });
    var stats = ee.Image.cat(images).reduceRegions({
      collection: plots, reducer: ee.Reducer.mean(), scale: 10,
      crs: 'EPSG:32737', tileScale: 4
    }).map(function(f) {
      var out = {Farm_ID: f.get('Farm_ID'), Ward: f.get('Ward'), year: year, season: s.name,
                 start_date: iso(start), end_date: iso(end - DAY), composites: list.length};
      NAMES.forEach(function(n) {
        var values = ee.FeatureCollection(list.map(function(p, k) {
          return ee.Feature(null, {date: iso(p[0]), v: f.get(n + '_' + k),
                                   valid: f.get('valid_' + k)});
        })).filter(ee.Filter.notNull(['v', 'valid']))
          .filter(ee.Filter.gte('valid', MIN_VALID));
        var count = values.size();
        var top = values.sort('v', false);
        out[n + '_mean'] = values.aggregate_mean('v');
        out[n + '_peak'] = values.aggregate_max('v');
        out[n + '_peak_date'] = ee.Algorithms.If(count.gt(0),
          ee.Feature(top.first()).get('date'), 'NO_DATA');
        if (n === 'NDVI') {
          out.valid_composites = count;
          out.flag = ee.Algorithms.If(count.gte(4), 'OK', 'INSUFFICIENT_DATA');
        }
      });
      return ee.Feature(null, out);
    });
    seasonal = seasonal.merge(stats);
  });
});

// ===== 7. GRAPHS (gaps = cloudy periods) =====
FARM_LIST.forEach(function(x, i) {
  print(ui.Chart.image.series({
    imageCollection: composites, region: ee.Feature(plots.filter(
      ee.Filter.eq('Farm_ID', x[1])).first()).geometry(),
    reducer: ee.Reducer.mean(), scale: 10
  }).setOptions({title: x[1] + ': eight vegetation indices',
    vAxis: {title: 'Index value'}, lineWidth: 1, pointSize: 2, interpolateNulls: false}));
});
['NDVI', 'NDRE', 'NDMI'].forEach(function(n) {
  print(ui.Chart.image.seriesByRegion({
    imageCollection: composites, regions: plots, reducer: ee.Reducer.mean(),
    band: n, scale: 10, seriesProperty: 'Farm_ID'
  }).setOptions({title: n + ' comparison of nine farms', lineWidth: 1, pointSize: 2}));
});

// ===== 8. MAPS AND GEOTIFF EXPORTS =====
var ndviVis = {min: 0.1, max: 0.85,
  palette: ['8c510a', 'd8b365', 'f6e8c3', 'a6d96a', '1a9850', '00441b']};
Map.centerObject(farms, 12);
YEARS.forEach(function(year) {
  SEASONS.forEach(function(s) {
    var col = s2.filterDate(iso(Date.UTC(year, s.m0 - 1, 1)), iso(Date.UTC(year, s.m1 - 1, 1)));
    var name = s.name + '_' + year;
    var peak = col.select('NDVI').max().rename('NDVI_peak');
    var image = col.mean().addBands(peak).toFloat().clip(area);
    Map.addLayer(peak.clip(area), ndviVis, 'NDVI peak ' + name,
                 year === 2025 && s.name === 'Masika');
    Export.image.toDrive({image: image, description: 'S2_Indices_' + name,
      folder: 'AGE418_Indices', fileNamePrefix: 'S2_Indices_' + name,
      region: area, scale: 10, crs: 'EPSG:32737', maxPixels: 1e10});
  });
});
Map.addLayer(farms.style({color: '000000', fillColor: '00000000', width: 2}), {}, 'Farms');

// ===== 9. SENTINEL-1 RADAR (one relative orbit, linear units) =====
var s1All = ee.ImageCollection('COPERNICUS/S1_GRD_FLOAT')
  .filterBounds(farms.geometry()).filterDate('2021-01-01', '2026-02-01')
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'));
var orbit = s1All.aggregate_array('relativeOrbitNumber_start').reduce(ee.Reducer.mode());
var s1 = s1All.filter(ee.Filter.eq('relativeOrbitNumber_start', orbit));
print('Sentinel-1 images per orbit:', s1All.aggregate_histogram('relativeOrbitNumber_start'));
print('Orbit used:', orbit, 'Pass:', s1.aggregate_histogram('orbitProperties_pass'));

var radar = s1.map(function(img) {
  var x = img.select(['VV', 'VH']);
  return x.addBands(x.select('VH').divide(x.select('VV')).rename('VH_VV_pixel'))
    .addBands(x.log10().multiply(10).rename(['VV_dB', 'VH_dB']))
    .set('system:time_start', img.get('system:time_start'));
});
var radarTable = s1.map(function(img) {
  return img.select(['VV', 'VH']).reduceRegions({
    collection: plots, reducer: ee.Reducer.mean(), scale: 10, crs: 'EPSG:32737'
  }).map(function(f) {
    return f.set('date', img.date().format('YYYY-MM-dd'));
  });
}).flatten().filter(ee.Filter.notNull(['VV', 'VH'])).map(function(f) {
  var vv = ee.Number(f.get('VV')), vh = ee.Number(f.get('VH'));
  return f.set({VH_VV: vh.divide(vv), VV_dB: vv.log10().multiply(10),
                VH_dB: vh.log10().multiply(10), orbit: orbit});
});
['VH_dB', 'VV_dB'].forEach(function(n) {
  print(ui.Chart.image.seriesByRegion({
    imageCollection: radar, regions: plots, reducer: ee.Reducer.mean(),
    band: n, scale: 10, seriesProperty: 'Farm_ID'
  }).setOptions({title: 'Sentinel-1 ' + n, lineWidth: 1, pointSize: 1}));
});

// ===== 10. CSV EXPORTS =====
function toCSV(data, name, columns) {
  Export.table.toDrive({collection: data, description: name, fileNamePrefix: name,
    folder: 'AGE418_Indices', fileFormat: 'CSV', selectors: columns});
}
toCSV(series, 'S2_TimeSeries_10day',
      ['Farm_ID', 'Ward', 'date', 'end_date', 'n_scenes', 'valid', 'flag'].concat(NAMES));
var cols = ['Farm_ID', 'Ward', 'year', 'season', 'start_date', 'end_date',
            'composites', 'valid_composites', 'flag'];
NAMES.forEach(function(n) { cols.push(n + '_mean', n + '_peak', n + '_peak_date'); });
toCSV(seasonal, 'S2_Seasonal_Statistics', cols);
toCSV(radarTable, 'S1_TimeSeries',
      ['Farm_ID', 'Ward', 'date', 'orbit', 'VV', 'VH', 'VH_VV', 'VV_dB', 'VH_dB']);
toCSV(pixels, 'Farm_Pixel_Counts', ['Farm_ID', 'Ward', 'pixels_10m']);

// ===== 11. RADAR SEASONAL STATISTICS =====
var radarSeasonal = ee.FeatureCollection([]);
YEARS.forEach(function(year) {
  SEASONS.forEach(function(s) {
    var start = iso(Date.UTC(year, s.m0 - 1, 1)), end = iso(Date.UTC(year, s.m1 - 1, 1));
    var col = s1.filterDate(start, end).select(['VV', 'VH']);
    var stats = col.mean().reduceRegions({   // averaged in LINEAR units
      collection: plots, reducer: ee.Reducer.mean(), scale: 10, crs: 'EPSG:32737'
    }).map(function(f) {
      var vv = f.get('VV'), vh = f.get('VH');
      var ok = ee.Number(col.size()).gt(0);
      var out = ee.Feature(null, {Farm_ID: f.get('Farm_ID'), Ward: f.get('Ward'),
        year: year, season: s.name, images: col.size(), VV: vv, VH: vh});
      return ee.Feature(ee.Algorithms.If(ok, out.set({
        VH_VV: ee.Number(vh).divide(vv),
        VV_dB: ee.Number(vv).log10().multiply(10),
        VH_dB: ee.Number(vh).log10().multiply(10)}), out));
    });
    radarSeasonal = radarSeasonal.merge(stats);
  });
});
toCSV(radarSeasonal, 'S1_Seasonal_Statistics',
      ['Farm_ID', 'Ward', 'year', 'season', 'images', 'VV', 'VH', 'VH_VV', 'VV_dB', 'VH_dB']);
