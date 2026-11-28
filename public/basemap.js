/* Shared satellite picture for the globe and the town map. */
(function (root) {
  root.NL_IMAGERY =
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  root.NL_PLACES =
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
  root.NL_ATTRIB_IMAGERY =
    "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
  root.NL_ATTRIB_PLACES = "Esri, HERE, Garmin, © OpenStreetMap contributors";
  root.NL_NIGHT = {
    "raster-brightness-min": 0.04,
    "raster-brightness-max": 0.76,
    "raster-saturation": -0.1,
    "raster-contrast": 0.06,
    "raster-hue-rotate": 8,
  };
})(window);
