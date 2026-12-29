/* Sectors, fleet, stations and limits. Everything here can be changed in Settings; the values below are the start values. */
export const SECTORS = [
  { id: 'B738', name: 'B737-800', long: 'Boeing 737-800 NG', aims: /^(B?73\w|B738)$/ },
  { id: 'Q400', name: 'Q400', long: 'Dash 8 Q400', aims: /^(DH8D|DH4|Q400)$/ },
  { id: 'Q200', name: 'Q200', long: 'Dash 8 Q200', aims: /^(DH8B|DH2|Q200)$/ },
  { id: 'ATR72', name: 'ATR 72', long: 'ATR 72-600', aims: /^(AT7\w|AT76|ATR\w*)$/ }
];
export const secName = id => (SECTORS.find(s => s.id === id) || {}).name || 'Sector ?';
export const sectorOfType = t => { const u = (t || '').toUpperCase(); const s = SECTORS.find(x => x.id === u || x.aims.test(u)); return s ? s.id : null; };

export const DEFAULTS = {
  base: 'ALG',
  tzOffsetH: 1,
  fleet: {
    '7T-VCA': 'B738', '7T-VCB': 'B738', '7T-VCC': 'B738', '7T-VCD': 'B738', '7T-VCE': 'B738', '7T-VCF': 'B738', '7T-VCG': 'B738',
    '7T-VCL': 'Q400', '7T-VCM': 'Q400', '7T-VCN': 'Q400', '7T-VCO': 'Q400',
    '7T-VCP': 'Q200', '7T-VCQ': 'Q200', '7T-VCR': 'Q200', '7T-VCS': 'Q200',
    '7T-VUA': 'ATR72'
  },
  cabinMin: { B738: 4, Q400: 2, Q200: 1, ATR72: 2 },
  reportMin: 75, postMin: 30, dhReportMin: 30,
  restBaseH: 12, restAwayH: 10,
  fdpBaseH: 13, fdpPerSectorMin: 30, fdpFreeSectors: 2, fdpMinH: 9,
  maxConsecDutyDays: 6, restAfterExtended: 2,
  turnMin: 25,            // minimum ground time used when a delay moves the next flight of the aircraft
  dhBeforeStdMin: 45,     // a positioned pilot must land at least this long before STD
  dhConnectMin: 30,       // connection between two positioning flights
  callOutMin: 60,         // a pilot called now cannot leave before this
  offCodes: ['RLH', 'OFF', 'OFFD'],
  leaveCodes: ['CA', 'CM', 'CONG', 'INPV', 'TEMP', 'ROFF', 'ABS'],
  groundCodes: ['SIM', 'SIMI', 'VM', 'VMC', 'BUR', 'DA', 'QTB', 'CRM', 'DGR', 'TRG', 'CRS', 'GND', 'LPC', 'OPC', 'OWN'],
  // stations with no known Air Algerie service: nearest airports to ask for
  near: { HRM: ['GHA', 'LOO'] }
};

/* Air Algerie domestic routes seen on public booking sites (Dec 2026). Numbers and days change: they are leads to check,
   so the app never shows a time for them. Paste the AH timetable on the Positioning page to get real times. */
export const AH_ROUTES = `6222 ALG HME|6226 ALG HME|6223 HME ALG|6227 HME ALG|6038 ALG BLJ|6039 BLJ ALG|6026 ALG CZL|6257 CZL ALG|6252 ALG ELU|6253 ELU ALG|6255 ELU ALG|6166 CZL ELG|6400 OGX IAM|6401 IAM OGX|6400 ORN OGX|6401 OGX ORN|6292 ALG DJG|6295 DJG ALG|6408 ALG ELG|6520 ALG ELG|6384 ORN AZR|6385 AZR ORN|6254 ORN ELU|6253 ORN ELU|6255 ELU ORN|6252 ELU ORN|6212 ALG QSF|6213 QSF ALG|6152 TIN AZR|6158 AZR TIN|6150 TIN CBH|6349 TIN CZL|6348 CZL TIN|6139 TIN ALG|6152 ALG TIN|6388 ORN CBH|6389 CBH ORN|6352 CZL TMR|6355 DJG CZL|6477 EBH ALG|6252 ELU VVZ|6250 ELU VVZ|6156 ALG TMX|6157 TMX ALG|6254 ELU TMR|6255 TMR ELU|6059 GJL ALG|6216 ALG OGX|6304 ALG OGX|6217 OGX ALG|6225 OGX ALG|6305 OGX ALG|6304 OGX VVZ|6164 AAE ORN|6165 ORN AAE|6351 GHA CZL|6148 ALG CBH|6132 ALG CBH|6136 ALG CBH|6133 CBH ALG|6244 ALG IAM|6245 IAM ALG|6297 INZ ALG|6478 AZR BMW|6454 AZR BMW|6455 BMW AZR|6478 BMW TMR|6404 ORN TMR|6184 ALG ORN|6140 ALG AZR|6141 AZR ALG|6256 CZL ELU|6257 ELU CZL|6471 GHA ALG|6470 GHA VVZ|6177 AAE ALG|6118 ALG TLM|6392 ORN TIN|6393 TIN ORN|6347 CBH CZL|6346 CZL CBH|6342 CZL OGX`
  .split('|').map(s => { const [flt, dep, arr] = s.split(' '); return { flt: 'AH ' + flt, dep, arr }; });

export const CITY = { ALG: 'Alger', ORN: 'Oran', CZL: 'Constantine', AAE: 'Annaba', HME: 'Hassi Messaoud', HRM: "Hassi R'Mel", ELU: 'El Oued', AZR: 'Adrar', QSF: 'Sétif', BJA: 'Béjaïa', TGR: 'Touggourt', IAM: 'In Amenas', ELG: 'El Goléa', GHA: 'Ghardaïa', LOO: 'Laghouat', CBH: 'Béchar', TIN: 'Tindouf', TMR: 'Tamanrasset', TMX: 'Timimoun', BMW: 'Bordj Badji Mokhtar', MZW: 'Mécheria', DJG: 'Djanet', INZ: 'In Salah', TLM: 'Tlemcen', OGX: 'Ouargla', VVZ: 'Illizi', BLJ: 'Batna', GJL: 'Jijel', EBH: 'El Bayadh', MPL: 'Montpellier', TLS: 'Toulouse' };

export const PILOT = ['CP', 'FO'];
export const isPilot = r => PILOT.includes(r);
export const RANK = { CP: 'Captain', FO: 'First Officer', PU: 'Purser', SA: 'Senior cabin crew', CA: 'Cabin crew', CC: 'Cabin crew', STG: 'Trainee cabin crew' };
export const RANK_FR = { CP: 'CDB', FO: 'OPL', PU: 'CC', SA: 'SA', CA: 'PNC', CC: 'PNC', STG: 'STG' };
export const CODE = { SBY: 'Standby', ASBY: 'Airport standby', EOS: 'EOS', AVLB: 'Available', RLH: 'Rest day', SIM: 'Simulator', VMC: 'Medical visit', VM: 'Medical visit', BUR: 'Office', OWN: 'OWN', DA: 'DA', QTB: 'QTB course', FLT: 'Flight' };
