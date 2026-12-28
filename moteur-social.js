/* Moteur social et retraite, règles 2026, euros constants.
   Commun au comparateur de statut du dirigeant et à l'outil Répartition ou capitalisation,
   pour que les deux donnent exactement les mêmes chiffres.
   Contrôlé contre le module Comparatif Statuts de Maxirem, mode détaillé. */
// Moteur de calcul : comparaison assimilé salarié / gérant majoritaire TNS
// Paramètres 2026, euros constants. Moteur contrôlé contre Maxirem (Comparatif Statuts, mode détaillé).
var DEFAULT_PARAMS = {
  pass: 48060,
  smicAnnuel: 22404,
  irTranches: [[11600, 0], [29579, 0.11], [84577, 0.30], [181917, 0.41], [Infinity, 0.45]],
  qfPlafondDemiPart: 1807,
  decoteSeul: [897, 1982], decoteCouple: [1483, 3277], decoteTaux: 0.4525,
  abatt10Min: 509, abatt10Max: 14555,
  pfuIR: 0.128, pfuPS: 0.186,
  isReduitSeuil: 42500, isReduit: 0.15, isNormal: 0.25,
  aaAchat: 20.1877, aaService: 1.4587, aaTauxT1: 0.062, aaTauxT2: 0.17,
  rciAchat: 21.726, rciService: 1.347,
  trimRequis: 172, ageLegal: 64, ageTauxPlein: 67,
  decoteTrim: 0.00625, surcoteTrim: 0.0125, decoteMaxTrim: 20,
  psBase: 0.091, psAA: 0.101, psRCI: 0.091, psSupp: 0.101, psCapital: 0.186,
  aaTauxAppel: 1.27,
  ijMaxSalarie: 42.97,
  capitalDecesSalarie: 4009, capitalDecesTNS: 0.20, invalPartielle: 0.30, invalTotale: 0.50, mtp: 15199,
};

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function pos(x) { return Math.max(0, x); }

// ---------- Impôt sur le revenu ----------
function partsFiscales(couple, enfants) {
  var p = couple ? 2 : 1;
  for (var i = 1; i <= enfants; i++) p += (i <= 2 ? 0.5 : 1);
  return p;
}
function bareme(revenu, parts, P) {
  var q = revenu / parts, impot = 0, prev = 0;
  for (var i = 0; i < P.irTranches.length; i++) {
    var lim = P.irTranches[i][0], t = P.irTranches[i][1];
    if (q > prev) impot += (Math.min(q, lim) - prev) * t;
    prev = lim;
  }
  return impot * parts;
}
function tmi(revenu, parts, P) {
  var q = revenu / parts;
  for (var i = 0; i < P.irTranches.length; i++) {
    if (q <= P.irTranches[i][0]) return P.irTranches[i][1];
  }
  return 0.45;
}
function impotRevenu(revenuImposable, couple, enfants, P) {
  var parts = partsFiscales(couple, enfants);
  var partsBase = couple ? 2 : 1;
  var brut = bareme(revenuImposable, parts, P);
  var sansEnfant = bareme(revenuImposable, partsBase, P);
  var demiParts = (parts - partsBase) * 2;
  var plafonne = Math.max(brut, sansEnfant - demiParts * P.qfPlafondDemiPart);
  var d = couple ? P.decoteCouple : P.decoteSeul;
  var decote = plafonne < d[1] ? Math.min(plafonne, pos(d[0] - P.decoteTaux * plafonne)) : 0;
  return { parts: parts, impotBrut: plafonne, plafonnementQF: plafonne - brut, decote: decote,
           impot: pos(plafonne - decote), tmi: tmi(revenuImposable, parts, P) };
}
function abattement10(x, P) { return x <= 0 ? 0 : clamp(x * 0.1, Math.min(P.abatt10Min, x), P.abatt10Max); }

// ---------- Assimilé salarié ----------
function salarieFromBrut(B, I, P) {
  var pass = P.pass;
  var tauxPrevTA = Math.max(I.as_prevTA / 100, 0.015);
  var prevEmp = tauxPrevTA * Math.min(B, pass) + I.as_prevTB / 100 * clamp(B - pass, 0, 3 * pass);
  var mutEmp = I.as_mutEmp, mutSal = I.as_mutSal;
  var peroEmp = I.as_pero / 100 * Math.min(B, 8 * pass);
  var limSocPrev = Math.min(0.06 * pass + 0.015 * B, 0.12 * pass);
  var reintPrev = pos(prevEmp + mutEmp - limSocPrev);
  var limSocPero = 0.05 * Math.min(B, 5 * pass);
  var peroCollectif = !I.as_peroHorsCategorie;
  var reintPero = peroCollectif ? pos(peroEmp - limSocPero) : peroEmp;
  var A = B + reintPrev + reintPero;
  var lines = [];
  function L(nom, base, ts, tp) { lines.push({ nom: nom, base: base, ts: ts, ms: base * ts, tp: tp, mp: base * tp }); }
  var TA = Math.min(A, pass), T2 = clamp(A - pass, 0, 7 * pass);
  var tauxMal = A <= 2.25 * P.smicAnnuel ? 0.07 : 0.13;
  var tauxAF = A <= 3.3 * P.smicAnnuel ? 0.0345 : 0.0525;
  L("Maladie", A, 0, tauxMal);
  L("Vieillesse plafonnée", TA, 0.069, 0.0855);
  L("Vieillesse déplafonnée", A, 0.004, 0.0211);
  L("Contribution solidarité autonomie", A, 0, 0.003);
  L("Allocations familiales", A, 0, tauxAF);
  L("Accident du travail", A, 0, I.as_at / 100);
  L("FNAL", I.effectif >= 50 ? A : TA, 0, I.effectif >= 50 ? 0.005 : 0.001);
  L("APEC", Math.min(A, 4 * pass), 0.00024, 0.00036);
  if (A > pass) L("Contribution exceptionnelle temporaire", Math.min(A, 8 * pass), 0.0014, 0.0021);
  L("Retraite complémentaire T1", TA, 0.0315, 0.0472);
  if (T2 > 0) L("Retraite complémentaire T2", T2, 0.0864, 0.1295);
  L("Contribution d'équilibre général T1", TA, 0.0086, 0.0129);
  if (T2 > 0) L("Contribution d'équilibre général T2", T2, 0.0108, 0.0162);
  L("Formation professionnelle", A, 0, I.effectif >= 11 ? 0.01 : 0.0055);
  L("Taxe d'apprentissage", A, 0, I.as_taxeApp ? 0.0068 : 0);
  L("Contribution au dialogue social", A, 0, 0.00016);
  var csgBase = 0.9825 * Math.min(B, 4 * pass) + pos(B - 4 * pass) + prevEmp + mutEmp + peroEmp;
  var csgDed = csgBase * 0.068, csgND = csgBase * 0.024, crds = csgBase * 0.005;
  lines.push({ nom: "CSG déductible", base: csgBase, ts: 0.068, ms: csgDed, tp: 0, mp: 0 });
  lines.push({ nom: "CSG non déductible", base: csgBase, ts: 0.024, ms: csgND, tp: 0, mp: 0 });
  lines.push({ nom: "CRDS", base: csgBase, ts: 0.005, ms: crds, tp: 0, mp: 0 });
  var csgAbond = I.abondement * 0.097;
  if (I.abondement > 0) lines.push({ nom: "CSG-CRDS sur abondement", base: I.abondement, ts: 0.097, ms: csgAbond, tp: 0, mp: 0 });
  var fsPrev = I.effectif >= 11 ? 0.08 * Math.min(prevEmp, limSocPrev) : 0;
  var fsPero = peroCollectif ? 0.16 * Math.min(peroEmp, limSocPero) : 0;
  var cotSal = 0, cotPat = 0;
  lines.forEach(function (l) { cotSal += l.ms; cotPat += l.mp; });
  cotSal += mutSal;
  var cotPatTot = cotPat + prevEmp + mutEmp + peroEmp + fsPrev + fsPero;
  var cout = B + cotPatTot;
  var net = B - cotSal;
  var limFiscPrev = Math.min(0.05 * pass + 0.02 * B, 0.02 * 8 * pass);
  var reintFiscPrev = pos(prevEmp + mutSal - limFiscPrev);
  var limFiscPero = pos(0.08 * Math.min(B, 8 * pass) - I.abondement);
  var reintFiscPero = pos(peroEmp - limFiscPero);
  var netImposable = net + csgND + crds + csgAbond + mutEmp + reintFiscPrev + reintFiscPero;
  var facultatif = prevEmp + mutEmp + mutSal + peroEmp + fsPrev + fsPero;
  return {
    brut: B, assiette: A, lignes: lines, cotSal: cotSal, cotPat: cotPat, cotPatTot: cotPatTot,
    prevEmp: prevEmp, mutEmp: mutEmp, mutSal: mutSal, peroEmp: peroEmp, forfaitSocial: fsPrev + fsPero,
    reintSociale: reintPrev + reintPero, cout: cout, net: net, netImposable: netImposable,
    obligatoire: cout - B + cotSal - facultatif, facultatif: facultatif,
    reintFiscale: reintFiscPrev + reintFiscPero,
    baseRetraite: Math.min(A, pass),
    pointsAA: (P.aaTauxT1 * TA + P.aaTauxT2 * T2) / P.aaAchat,
    cotisationsRetraite: TA * (0.069 + 0.0855) + A * (0.004 + 0.0211) + TA * (0.0315 + 0.0472) + T2 * (0.0864 + 0.1295)
  };
}
function salarieFromCout(C, I, P) {
  var lo = 0, hi = C;
  for (var k = 0; k < 80; k++) {
    var mid = (lo + hi) / 2;
    if (salarieFromBrut(mid, I, P).cout > C) hi = mid; else lo = mid;
  }
  return salarieFromBrut(lo, I, P);
}

// ---------- TNS ----------
function tauxMaladieTNS(r) {
  var pts = [[0.2, 0], [0.4, 0.015], [0.6, 0.04], [1.1, 0.065], [2, 0.077], [3, 0.085]];
  if (r <= 0.2) return 0;
  for (var i = 1; i < pts.length; i++) {
    if (r <= pts[i][0]) {
      var a = pts[i - 1], b = pts[i];
      return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]);
    }
  }
  return 0.085;
}
function cotisationsTNS(X, abond, P) {
  var pass = P.pass, lines = [];
  function L(nom, base, t) { lines.push({ nom: nom, base: base, t: t, m: base * t }); }
  var r = X / pass;
  if (r <= 3) L("Maladie-maternité", X, tauxMaladieTNS(r));
  else { L("Maladie-maternité, jusqu'à 3 PASS", 3 * pass, 0.085); L("Maladie-maternité, au-delà", X - 3 * pass, 0.065); }
  L("Indemnités journalières", Math.min(X, 5 * pass), 0.005);
  L("Retraite de base, jusqu'au PASS", Math.min(X, pass), 0.1787);
  if (X > pass) L("Retraite de base, au-delà", X - pass, 0.0072);
  L("Retraite complémentaire T1", Math.min(X, pass), 0.081);
  if (X > pass) L("Retraite complémentaire T2", clamp(X - pass, 0, 3 * pass), 0.091);
  L("Invalidité-décès", Math.min(X, pass), 0.013);
  var af = r <= 1.1 ? 0 : (r >= 1.4 ? 0.031 : 0.031 * (r - 1.1) / 0.3);
  L("Allocations familiales", X, af);
  lines.push({ nom: "Formation professionnelle (forfait)", base: pass, t: 0.0025, m: 0.0025 * pass });
  L("CSG déductible", X + abond, 0.068);
  L("CSG non déductible", X + abond, 0.024);
  L("CRDS", X + abond, 0.005);
  var tot = 0; lines.forEach(function (l) { tot += l.m; });
  var rc = 0.081 * Math.min(X, pass) + 0.091 * clamp(X - pass, 0, 3 * pass);
  var retraite = 0.1787 * Math.min(X, pass) + 0.0072 * pos(X - pass) + rc;
  return { lignes: lines, total: tot, csgND: (X + abond) * 0.029, rc: rc, retraite: retraite };
}
function assietteTNS(revBrut, P) {
  var ab = clamp(0.26 * revBrut, 0.0176 * P.pass, 1.30 * P.pass);
  return pos(revBrut - ab);
}
function tnsFromCout(C, divSoumis, I, P) {
  var facult = I.tns_per + I.tns_prev + I.tns_sante;
  var X0 = assietteTNS(C, P);
  var cot0 = cotisationsTNS(X0, I.abondement, P);
  var net = C - cot0.total - facult;
  var X = assietteTNS(C + divSoumis, P);
  var cot = cotisationsTNS(X, I.abondement, P);
  var cotDiv = cot.total - cot0.total;
  var benef = net + cot0.csgND + facult;
  var pass = P.pass;
  var limMad = Math.min(0.0375 * benef + 0.07 * pass, 0.03 * 8 * pass);
  var reintMad = pos(I.tns_prev + I.tns_sante - limMad);
  var bb = Math.min(benef, 8 * pass);
  var limPER = Math.max(0.1 * bb + 0.15 * pos(bb - pass), 0.1 * pass);
  var reintPER = pos(I.tns_per - limPER);
  var netFiscal = net + cot0.csgND + reintMad + reintPER;
  return {
    cout: C, assiette: X, assietteRemu: X0, lignes: cot.lignes, cotisations: cot0.total, cotDiv: cotDiv,
    net: net, netFiscal: netFiscal, facultatif: facult, reintFiscale: reintMad + reintPER,
    limPER: limPER, limMadelin: limMad,
    baseRetraite: Math.min(X, pass),
    pointsRCI: cot.rc / P.rciAchat,
    cotisationsRetraite: cot.retraite
  };
}

// ---------- Société et dividendes ----------
function impotSocietes(benef, P) {
  if (benef <= 0) return 0;
  return P.isReduit * Math.min(benef, P.isReduitSeuil) + P.isNormal * pos(benef - P.isReduitSeuil);
}

// ---------- Retraite ----------
function retraite(I, P, scen, anneeData) {
  var naissance = I.anneeNaissance;
  var anneeDepart = naissance + I.ageDepart;
  var anneeActuelle = 2026;
  var anneesPasse = Math.max(0, anneeActuelle - (naissance + I.ageDebut));
  var trimPasse = I.releve ? I.trimAcquis : 4 * anneesPasse;
  var aaPasse = I.releve ? I.pointsAAAcquis : anneesPasse * ((P.aaTauxT1 * Math.min(I.salPasse, P.pass) + P.aaTauxT2 * clamp(I.salPasse - P.pass, 0, 7 * P.pass)) / P.aaAchat);
  var rciPasse = I.releve ? I.pointsRCIAcquis : 0;
  var samPasse = I.releve ? I.samActuel : Math.min(I.salPasse, P.pass);
  var nbPasse = I.releve ? Math.min(25, Math.floor(I.trimAcquis / 4)) : anneesPasse;
  var nAvant = clamp(I.anneeChangement - anneeActuelle, 0, anneeDepart - anneeActuelle);
  var nApres = pos(anneeDepart - anneeActuelle - nAvant);
  var revenus = [], i;
  for (i = 0; i < nbPasse; i++) revenus.push(samPasse);
  for (i = 0; i < nAvant; i++) revenus.push(anneeData.baseAS);
  var baseApres = scen === "AS" ? anneeData.baseAS : anneeData.baseTNS;
  for (i = 0; i < nApres; i++) revenus.push(baseApres);
  revenus.sort(function (a, b) { return b - a; });
  var meilleures = revenus.slice(0, 25);
  var sam = meilleures.length ? meilleures.reduce(function (s, x) { return s + x; }, 0) / meilleures.length : 0;
  var trim = trimPasse + 4 * (nAvant + nApres);
  var manqueDuree = pos(P.trimRequis - trim);
  var manqueAge = pos((P.ageTauxPlein - I.ageDepart) * 4);
  var trimDecote = Math.min(manqueDuree, manqueAge, P.decoteMaxTrim);
  var taux = 0.5 - trimDecote * P.decoteTrim;
  var surcoteTrim = I.ageDepart > P.ageLegal ? Math.min(pos(trim - P.trimRequis), (I.ageDepart - P.ageLegal) * 4) : 0;
  var coefSurcote = 1 + surcoteTrim * P.surcoteTrim;
  var proratisation = Math.min(1, trim / P.trimRequis);
  var base = sam * taux * proratisation * coefSurcote;
  var coefComp = trimDecote > 0 ? pos(1 - trimDecote * 0.0125) : 1;
  var ptsAA = aaPasse + nAvant * anneeData.pointsAA_AS + (scen === "AS" ? nApres * anneeData.pointsAA_AS : 0);
  var ptsRCI = rciPasse + (scen === "TNS" ? nApres * anneeData.pointsRCI_TNS : 0);
  var aa = ptsAA * P.aaService * coefComp;
  var rci = ptsRCI * P.rciService * coefComp;
  var r = I.rendement / 100, cap = I.encoursSupp;
  var nTot = nAvant + nApres;
  for (var y = 0; y < nTot; y++) {
    var vers = (y < nAvant ? anneeData.suppAS : (scen === "AS" ? anneeData.suppAS : anneeData.suppTNS)) * (1 - I.fraisVersement / 100);
    cap = cap * (1 + r) + vers;
  }
  var duree = Math.max(1, Math.round(I.dureeRestitution) || 23);
  var verses = I.encoursSupp;
  for (var z = 0; z < nTot; z++) verses += (z < nAvant ? anneeData.suppAS : (scen === "AS" ? anneeData.suppAS : anneeData.suppTNS));
  var gains = pos(cap - verses);
  var capNet = cap - gains * P.psCapital;
  var retrait = cap / duree, retraitNet = capNet / duree;
  var obligBrut = base + aa + rci;
  var obligNet = base * (1 - P.psBase) + aa * (1 - P.psAA) + rci * (1 - P.psRCI);
  return {
    anneeDepart: anneeDepart, nAvant: nAvant, nApres: nApres, trimestres: trim, sam: sam, taux: taux,
    trimDecote: trimDecote, surcoteTrim: surcoteTrim, proratisation: proratisation, duree: duree,
    base: base, pointsAA: ptsAA, aa: aa, pointsRCI: ptsRCI, rci: rci,
    capital: cap, capitalNet: capNet, verses: verses, gains: gains,
    retrait: retrait, retraitNet: retraitNet, rente: retrait, renteNet: retraitNet,
    obligatoireBrut: obligBrut, obligatoireNet: obligNet, capitalEquivalent: obligNet * duree,
    brut: obligBrut + retrait, net: obligNet + retraitNet
  };
}

// ---------- Arbitrage rémunération / dividendes ----------
function arbitragePoint(statut, cout, I, P) {
  var R = I.resultat, abond = I.abondement, o, net, netFisc, benef, divNet, cotDiv = 0, ptsAA = 0, ptsRCI = 0, divDir;
  if (statut === "AS") {
    o = salarieFromCout(cout, I, P);
    net = o.net; netFisc = o.netImposable; benef = R - o.cout - abond; ptsAA = o.pointsAA;
  } else {
    o = tnsFromCout(cout, 0, I, P);
    net = o.net; netFisc = o.netFiscal; benef = R - cout - abond; ptsRCI = o.pointsRCI;
  }
  var is = impotSocietes(benef, P), distrib = pos(benef - is);
  divDir = distrib * I.partCapital / 100;
  if (statut === "AS") divNet = divDir * (1 - P.pfuIR - P.pfuPS);
  else {
    var soumis = pos(divDir - 0.10 * I.capitalPrimesCCA);
    cotDiv = tnsFromCout(cout, soumis, I, P).cotDiv;
    divNet = (divDir - soumis) * (1 - P.pfuIR - P.pfuPS) + soumis * (1 - P.pfuIR) - cotDiv;
  }
  var conj = I.revenusConjoint - abattement10(I.revenusConjoint, P);
  var ir = impotRevenu(netFisc - abattement10(netFisc, P) + conj, I.couple, I.enfants, P);
  return { cout: cout, net: net, is: is, div: divDir, divNet: divNet, cotDiv: cotDiv, ir: ir.impot,
           dispo: net + divNet + I.revenusConjoint - ir.impot - I.versementPerso, ptsAA: ptsAA, ptsRCI: ptsRCI };
}
function arbitrage(statut, I, P) {
  var R = pos(I.resultat - I.abondement), pas = Math.max(1000, Math.round(R / 40 / 500) * 500);
  var pts = [], best = null, c, p;
  for (c = 0; c <= R; c += pas) { p = arbitragePoint(statut, c, I, P); pts.push(p); if (!best || p.dispo > best.dispo) best = p; }
  for (c = pos(best.cout - pas); c <= Math.min(R, best.cout + pas); c += 250) { p = arbitragePoint(statut, c, I, P); if (p.dispo > best.dispo) best = p; }
  return { points: pts, best: best, actuel: arbitragePoint(statut, statut === "AS" ? I.coutAS : I.coutTNS, I, P) };
}

// ---------- Simulation complète ----------
function simuler(I, P) {
  P = P || DEFAULT_PARAMS;
  var R = I.resultat;
  var as = salarieFromCout(I.coutAS, I, P);
  var benefAS = R - as.cout - I.abondement;
  var isAS = impotSocietes(benefAS, P);
  var distribAS = pos(benefAS - isAS);
  var divAS = distribAS * I.partDistribuee / 100;
  var divDirAS = divAS * I.partCapital / 100;
  var divNetAS = divDirAS * (1 - P.pfuIR - P.pfuPS);
  var benefTNS0 = R - I.coutTNS - I.abondement;
  var isTNS = impotSocietes(benefTNS0, P);
  var distribTNS = pos(benefTNS0 - isTNS);
  var divTNS = distribTNS * I.partDistribuee / 100;
  var divDirTNS = divTNS * I.partCapital / 100;
  var seuil10 = 0.10 * I.capitalPrimesCCA;
  var divSoumis = pos(divDirTNS - seuil10);
  var tns = tnsFromCout(I.coutTNS, divSoumis, I, P);
  var divNetTNS = (divDirTNS - divSoumis) * (1 - P.pfuIR - P.pfuPS) + divSoumis * (1 - P.pfuIR) - tns.cotDiv;
  var conj = I.revenusConjoint - abattement10(I.revenusConjoint, P);
  var revImpAS = as.netImposable - abattement10(as.netImposable, P) + conj;
  var revImpTNS = tns.netFiscal - abattement10(tns.netFiscal, P) + conj;
  var irAS = impotRevenu(revImpAS, I.couple, I.enfants, P);
  var irTNS = impotRevenu(revImpTNS, I.couple, I.enfants, P);
  var dispoAS = as.net + divNetAS + I.revenusConjoint - irAS.impot - I.versementPerso;
  var dispoTNS = tns.net + divNetTNS + I.revenusConjoint - irTNS.impot - I.versementPerso;
  var anneeData = {
    baseAS: as.baseRetraite, baseTNS: tns.baseRetraite,
    pointsAA_AS: as.pointsAA, pointsRCI_TNS: tns.pointsRCI,
    suppAS: as.peroEmp, suppTNS: I.tns_per
  };
  var retAS = retraite(I, P, "AS", anneeData);
  var retTNS = retraite(I, P, "TNS", anneeData);
  var ecartRet = retAS.net - retTNS.net;
  var r = I.rendement / 100, n = retTNS.nApres, facteur = 0;
  for (var y = 0; y < n; y++) facteur = facteur * (1 + r) + 1;
  var duree = retTNS.duree;
  var capParEuro = facteur * (1 - I.fraisVersement / 100);
  var revParEuro = (capParEuro * (1 - P.psCapital) + P.psCapital * n) / duree;
  var perComplement = ecartRet > 0 && revParEuro > 0 ? ecartRet / revParEuro : 0;
  var capitalCible = perComplement * capParEuro;
  var mise = 1000, capMise = mise * (1 - I.fraisVersement / 100) * Math.pow(1 + r, n);
  var pe = {
    mise: mise, n: n, duree: duree, capital: capMise,
    capitalNet: capMise - pos(capMise - mise) * P.psCapital,
    aaPoints: mise / P.aaTauxAppel / P.aaAchat, rciPoints: mise / P.rciAchat
  };
  pe.aaBrut = pe.aaPoints * P.aaService; pe.aaNet = pe.aaBrut * (1 - P.psAA);
  pe.rciBrut = pe.rciPoints * P.rciService; pe.rciNet = pe.rciBrut * (1 - P.psRCI);
  pe.perBrut = pe.capital / duree; pe.perNet = pe.capitalNet / duree;
  var revJourAS = as.net / 365, revJourTNS = tns.net / 365;
  var ijObligAS = Math.min(as.brut / 365 * 0.5 * 1.0, P.ijMaxSalarie);
  var ijObligTNS = Math.min(tns.assiette, P.pass) / 730;
  return {
    P: P, as: as, tns: tns,
    societe: {
      AS: { benef: benefAS, is: isAS, distribuable: distribAS, dividendes: divAS, reserves: distribAS - divAS },
      TNS: { benef: benefTNS0, is: isTNS, distribuable: distribTNS, dividendes: divTNS, reserves: distribTNS - divTNS }
    },
    div: { AS: { dir: divDirAS, net: divNetAS }, TNS: { dir: divDirTNS, soumis: divSoumis, cot: tns.cotDiv, net: divNetTNS, seuil: seuil10 } },
    ir: { AS: irAS, TNS: irTNS, revImpAS: revImpAS, revImpTNS: revImpTNS },
    dispo: { AS: dispoAS, TNS: dispoTNS },
    coutTotal: { AS: as.cout + I.abondement, TNS: tns.cout + I.abondement },
    ret: { AS: retAS, TNS: retTNS, perComplement: perComplement, capitalCible: capitalCible,
           capParEuro: capParEuro, revParEuro: revParEuro, perEuro: pe },
    ij: { AS: { revJour: revJourAS, oblig: ijObligAS }, TNS: { revJour: revJourTNS, oblig: ijObligTNS } },
    prev: {
      AS: { refInval: Math.min(as.brut, P.pass), capitalDeces: P.capitalDecesSalarie },
      TNS: { refInval: Math.min(tns.assiette, P.pass), capitalDeces: P.capitalDecesTNS * P.pass }
    },
    arb: { AS: arbitrage("AS", I, P), TNS: arbitrage("TNS", I, P) }
  };
}
