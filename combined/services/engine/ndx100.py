"""Nasdaq-100 constituents after Dec 2026 annual reconstitution.

Source: Nasdaq press release 11 Dec 2026, effective before open Mon 21 Dec 2026.
Added:   ANT (Anthropic), GM, HLT, KMB, MDLN
Removed: ALNY, CRWV, DXCM, MCHP, ODFL
101 securities / 100 companies (GOOGL + GOOG). Re-check after Dec 2027.
"""
NDX100 = [
    "ADBE", "AMD", "ABNB", "ANT", "GOOGL", "GOOG", "AMZN", "AEP", "AMGN", "ADI",
    "AAPL", "AMAT", "APP", "ARM", "ASML", "ALAB", "ADSK", "ADP", "AXON", "BKR",
    "BKNG", "AVGO", "CDNS", "CTAS", "CSCO", "CCEP", "CMCSA", "CEG", "CPRT", "GM",
    "COST", "CRWD", "CSX", "DDOG", "HLT", "FANG", "DASH", "EXC", "FAST", "FER",
    "FTNT", "GEHC", "GILD", "HONA", "HON", "IDXX", "INTC", "INTU", "ISRG", "KDP",
    "KLAC", "LRCX", "LIN", "LITE", "MAR", "MRVL", "MELI", "META", "KMB", "MU",
    "MSFT", "MSTR", "MRNA", "MDLZ", "MPWR", "MNST", "NBIS", "NFLX", "NVDA", "NXPI",
    "ORLY", "MDLN", "PCAR", "PLTR", "PANW", "PAYX", "PYPL", "PDD", "PEP", "QCOM",
    "REGN", "RKLB", "ROP", "ROST", "SNDK", "STX", "SHOP", "SPCX", "SBUX", "SNPS",
    "TMUS", "TTWO", "TER", "TSLA", "TXN", "TRI", "VRTX", "WMT", "WDC", "WDAY",
    "XEL",
]
assert len(NDX100) == 101 and len(set(NDX100)) == 101
