// Direct CORS-enabled Wikimedia URLs ([~960px, ~1920px] for images, [file] for films),
// resolved once through the Commons API. Needed so WebGL can use the photos as textures.
const U = "https://upload.wikimedia.org/wikipedia/commons/";
const t = (path, name) => [`${U}thumb/${path}/${name}/960px-${name}`, `${U}thumb/${path}/${name}/1920px-${name}`];
const o = (path, name) => [`${U}${path}/${name}`, `${U}${path}/${name}`];
export const FOOTAGE_URLS = {
  "Kip Thorne at Caltech.jpg": o("2/22", "Kip_Thorne_at_Caltech.jpg"),
  "HiRISE image of MSL during EDL.png": t("9/92", "HiRISE_image_of_MSL_during_EDL.png"),
  "MRO sees Curiosity landing.jpg": o("d/d2", "MRO_sees_Curiosity_landing.jpg"),
  "Nokia Lumia 610-01.JPG": t("5/5b", "Nokia_Lumia_610-01.JPG"),
  "François Englert and Peter Higgs.jpg": o("4/44", "Fran%C3%A7ois_Englert_and_Peter_Higgs.jpg"),
  "Views of the LHC tunnel sector 3-4, tirage 2.jpg": t("4/46", "Views_of_the_LHC_tunnel_sector_3-4%2C_tirage_2.jpg"),
  "Photo of the Week- July 6, 2012 (7652236802).jpg": o("9/9b", "Photo_of_the_Week-_July_6%2C_2012_%287652236802%29.jpg"),
  "BBH gravitational lensing of gw150914.webm": [`${U}a/a4/BBH_gravitational_lensing_of_gw150914.webm`],
  "LIGO Hanford aerial 05.jpg": t("a/a6", "LIGO_Hanford_aerial_05.jpg"),
  "The Sound of Two Black Holes Colliding.webm": [`${U}5/5f/The_Sound_of_Two_Black_Holes_Colliding.webm`],
  "Fabiola Gianotti Royal Society.jpg": o("0/02", "Fabiola_Gianotti_Royal_Society.jpg"),
  "CERN ATLAS Detector.jpg": t("5/59", "CERN_ATLAS_Detector.jpg"),
  "Amateur radio field day station - geograph.org.uk - 280287.jpg": o("3/39", "Amateur_radio_field_day_station_-_geograph.org.uk_-_280287.jpg"),
  "Repair Cafe by Ilvy Njiokiktjien.jpg": t("e/e8", "Repair_Cafe_by_Ilvy_Njiokiktjien.jpg"),
  "Entrance to Svalbard Global Seed Vault in 2008.jpg": t("9/97", "Entrance_to_Svalbard_Global_Seed_Vault_in_2008.jpg"),
  "Secretary Kerry Joins Plenary Session of the COP21 Climate Change Conference (23581886671).jpg": t("6/60", "Secretary_Kerry_Joins_Plenary_Session_of_the_COP21_Climate_Change_Conference_%2823581886671%29.jpg"),
  "Rainer Weiss EM1B8841 (24027015857).jpg": [`${U}thumb/4/41/Rainer_Weiss_EM1B8841_%2824027015857%29.jpg/960px-Rainer_Weiss_EM1B8841_%2824027015857%29.jpg`, `${U}4/41/Rainer_Weiss_EM1B8841_%2824027015857%29.jpg`],
  "Pluto Flyover from New Horizons.webm": [`${U}1/1e/Pluto_Flyover_from_New_Horizons.webm`],
  "Pluto in True Color - High-Res.jpg": t("e/ef", "Pluto_in_True_Color_-_High-Res.jpg"),
  "New-York VIA-VERDE community-garden (12222069676).jpg": o("d/dd", "New-York_VIA-VERDE_community-garden_%2812222069676%29.jpg"),
  "Emmanuelle Charpentier and Jennifer Doudna.jpg": [`${U}thumb/6/60/Emmanuelle_Charpentier_and_Jennifer_Doudna.jpg/960px-Emmanuelle_Charpentier_and_Jennifer_Doudna.jpg`, `${U}6/60/Emmanuelle_Charpentier_and_Jennifer_Doudna.jpg`],
  "Rooftop solar panels in Caldicot - geograph.org.uk - 6388281.jpg": [`${U}thumb/8/8c/Rooftop_solar_panels_in_Caldicot_-_geograph.org.uk_-_6388281.jpg/960px-Rooftop_solar_panels_in_Caldicot_-_geograph.org.uk_-_6388281.jpg`, `${U}8/8c/Rooftop_solar_panels_in_Caldicot_-_geograph.org.uk_-_6388281.jpg`],
  "People studying in the Wolfson Reading Room of Manchester Central Library 01.jpg": t("d/df", "People_studying_in_the_Wolfson_Reading_Room_of_Manchester_Central_Library_01.jpg")
};
