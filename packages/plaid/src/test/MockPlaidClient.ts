import { type IContext, type IPlaidClient, type IPlaidClientFactory } from "@core/common";

export const instances = [
  {
    institutions: [
      {
        country_codes: ["US"],
        dtc_numbers: ["2236"],
        institution_id: "ins_127989",
        logo: "iVBORw0KGgoAAAANSUhEUgAAAJgAAACYCAMAAAAvHNATAAAA6lBMVEUAAAD////////////////////////////////////////////////////////////////////////////////qUmn74ubnNVD4xc398fLlJkT1qLTf4+zpRFzrYHb509rvfY7xjJuAkLTzmqfxi5vzmai/x9lBWY7v8fXtb4LjGDftboIhPXwBIWkRL3P3t8D2t8HsYHbvfo7P1ePzmqigrMeQnr3oRF1RZphhdaGQnb0xS4Wfq8dgdKHuboL609lwgqtgdaFwgqqvutCfrMevudCQnr5BWY/pQ11RZpeQnb70qLRRZ5f98fO30r7oAAAAFHRSTlMA3yDvv0AQn2DPcFCAoJAwf4+vXxXsOc8AAAYDSURBVHhe7ZwHcus4EESZo5L9h1nROfvnvDmn+19nvevvoqimQAKgRFTtvguwa7pnIEIgNFmM0DtwLV/X6V903bLcQWCPtR4ZB65v0jZ8N7B7EGUHFmhCTCvYZ+kc+8Ck1uhuqO0FUNWM6e7cVGdikhC6Z+yyWK5J4ri7kmZbJIllKyILsbo21ABZShjqTKhDJo7WEaFOnaJ73ZTrkAAV/AxNAhQomnNAO+JAKmmGTjtDl7DzmUk7xBS2c0I7ZiIWL5d2jiuiy6c94BuqxB5bQBVdqEwVXahMFV2oTA1diN52EfBpz/jtlLm0d1zhea/AGuBRLzxrDL5JvWA2tKYDDalIax5QbxwoEjAkVGOyIqajxgRDDhUxEgmbOlKxzpxQ7wxqk08KYKiRfMRSpGCIDcIsIiVLZpMkWfEyn13eZ9Il67Rg6Sq6+kJ0+o1cybpM2PN5frVG8jKVKVm3LZku31W0XQprcztvybiIqnWL5ddyT6hIUXSabnbAfF1bVMSS418nXrLVY6zyFxsPz6p1E7DUlJgVacQqTFwk65Zyl80WjX4cXW0yO61qS6/XhXMOkJH2hMmf88cBAXWDsuWXRSYc/5BESK+TTW0v7quGz09SEsEGJ6W1JZcxyTPi6smLn89qtZWeNvVhlhYxT1+OW8k6uru9vfvzzZSAItrshJiQ7DTK/5Edt/cyoEam390+8Qtqo3jd0vwE0x6Xi3wraQH8sNgmq+T8jOp4Gl3RaVZTq2oOV3G7nxhms4koC3kePchKGbMYpbFDZgvKQtK0duFC8uWC2IybIrYu6+anqr93H6ZtFi5UBfqRgD3Fzm5KWXdHNbH7UDqLyXpXp+pF2nrv098q6/y25Oii4m9ZxjeEoIfYGWz8B2HbwlVpxSnErpT2QztZaCE7/ePmzN9UDPvx0d/S4ovtsmC6AenxtldyuzlcF+Avr6worVf18sHwpCCEwrqmnJ5vdfHb2wrvp+KystVTd/waE+BpA9C13cWPpb8w1kAWe1FPK298uEyNtCG6WPL9ulGvNlx8C8sSyMJH1q/76KdbrpTo1aczcBE14zhFWWg3klT9tDaEfYKKQCHBYngPwGyhLCSKq4NMpwqfz1uE/u4InyYpa3NF0PGVcvoVs1yl5pI0QWeYspqHnK4RMj16zyrXW3QRn8QpC9GITXO5XqM5y4xTFrcwbMbNci2iduEqEoYsAWGvNprxFVVZoTHHzC0FlCUk7CN7di1mOLkyAuI5pywUhh3Kml0rVi9iuDCILJredqe/QeqhGZnPSpPmcYrgHEM+30Dq65txtmBuDGF/sIX51MjRDaQ+wwc+ji5Uj+QFMYC1ksH09wv0p7lc6azWRch8vbAh8bPEdBGQLTnCBbjaiHjB3CQpM/TYts0M+Des0xybkV0udLGZQAtlbczv25YrWvBsKhpCNmJmsFy4VnEw5twZjq9hSLQs1zwjHvhPixVJQ5aXQqHHLQKYFxxFizL0esaxLrI3VQLi5fhLXx4zRj13uXAbakzcxEm9O9lcoly4O2wSPyfQjZB6KBcHpvi/zjEBK9FmRCz2djrvhEPyP0iIQPYAAdtGsJtnvAqFrKWNxySIrj0yIkmyOhuTheSxWHkvF3U2fp3JnyNz5Lx8ncuu2DgsuvAylbcRnezEyyKRtxHHfhd9GSdS3Yg9WTIgOU5gDZLA00qE44/7wrO40+OAQwLE7Fxm3Z7tt0mWv67hdVwMAw+2SQctv+/+LKBN8jyPSR5b3cOTWDJFTugqWTJX4SPNyIB6Z6D0sXkkpJ7xtC0cKpV85lquyueMoSJGIiPqjZHSn5ip/1Ee4ikSMGSgyMhHhrR3hkp87I/4GsBozf8/FNcN9T/5V/+SBPWvlUAMv5eP/RWZZ0NHE2HQ47xn4/V8PY76Fwohzoh2xMjR5PD0ndgYatIYO+jOQyiXEkXTQ60jnE4HxwDK1Z+f6t8LaNn/mQse0VC1bhI1RDvUhMh3jj00uVWNbG0vhEOdS5Wj7Y9xy6t9e7p3eOhv1+S7Qb9XNdvBwLWs8vpo33JHXig9Rv8G+MxS+LqktYUAAAAASUVORK5CYII=",
        name: "Bank of America",
        oauth: true,
        primary_color: "#e31837",
        products: [
          "assets",
          "auth",
          "balance",
          "transactions",
          "signal",
          "identity_match",
          "income_verification",
          "identity",
          "liabilities",
          "processor_payments",
          "recurring_transactions",
          "statements",
          "transfer",
        ],
        routing_numbers: ["011000138", "011000206"],
        url: "https://www.bankofamerica.com",
      },
      {
        country_codes: ["US"],
        institution_id: "ins_100638",
        logo: "iVBORw0KGgoAAAANSUhEUgAAAJgAAACYCAMAAAAvHNATAAAAilBMVEVHcEz////////////////////////9/fz////////////////////////////l38////////8CVzYAUi+chksNXTzP3NX2+PYscFOVt6gASybh6eTb4tvt8OsbZkc7eV5/ppRmloBakHnB1MylwbRGgWdSiXG1y8GLr59yn4vZ0burmGbKvp+7rISmmgTVAAAAEXRSTlMAoIE1EtCq/iHglmnC7UviuvwsB+AAAAmTSURBVHja1VyHcuIwED0IIErIIAu5924C//97tyu5cAGCTdXtTMYicnnefVsk2/rz506ZfHyNR7PN53SxJmS9mH5uZqPx18fkzxtlvlpuFvSCLDbL1fwtoEYXMR2hG70W3NeyB6gW3PLrRboaD0BVYxs/XW+T1ZTeJNPVM91hviT0ZiHLZ6ltProDloA2ega0jxl9gMw+Hq2th8AS0B6qtdWaPkzWq8dZcUofKtPH2HMyog+X0QNix9eaPkHWd2eDMX2SjO9zxk/6NPmcq2bG+805pk+WG825pE+X5S24ZvQFMhsevT7pS+RzYESbTOmLZDoI2WRBXyaLiYr6GqizT/pS+VTKH2/wzSV9uSyViPc35oAv+ha5mjfn6/cAW8/Vcsjerjmmb5OxggS7SrPJ+p3A1pczwIi+VUYXx4/0zXJpvDl9N7DphXkA+nZZqRRar4bZGVVAZgoy/xL/Z2oAO1HZnCoic7Vi68UoOyeqACPzd5fTvcrsCVEHGJmoFfTPh/+pSsCmCsaKnxFjrBawrsheqAVsoUSl/1v1v1QN2FJNS7a2nFPlZK5edD2Osb0LC4drrBp0gZJpR+IOLDH6UswImMZMYwiw3O5gDTl0MYhikbh9fRAw0zR9PAq2ZjiQZKtBZmHy9K6FkiYOpaloFrpBHdh6wuZWLSkhpBJ6JkTul8J+VG/6k6Rp6ack6xnFCkDl88Yglc1sEMYjl4sm08yihN8CWCh7bTuDH0iACIjgN/slYOG6vwqaVnoayTa9cOkcgCU5k7YkAWNBGWagwQA6qrLyNcZNjWXSgnD5EKRKhMdoDC6rw/GVFcF+vmNqWob9YQGduWh5/15u05f7nsnQihaTtkT/hIsRuAJA9UGJ6ZGhDbh62WoaOjj4IxyK6oSNlsLRRdPJnQvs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",
        name: "Appletree Credit Union",
        oauth: false,
        primary_color: "#5f8446",
        products: [
          "assets",
          "balance",
          "transactions",
          "signal",
          "identity_match",
          "income_verification",
          "identity",
          "recurring_transactions",
        ],
        routing_numbers: ["275082471"],
        url: "https://www.netbranch.app.fiserv.com/appletree",
      },
    ],
    request_id: "E6WErTgZC6V2xIN",
  },
];

export class MockPlaidClientFactory implements IPlaidClientFactory {
  create(_ctx: IContext): IPlaidClient {
    return new MockPlaidClient();
  }
}

export class MockPlaidClient implements IPlaidClient {
  getInstitutionLogo(_ctx: IContext, _query: string): Promise<string | null | undefined> {
    return Promise.resolve("base64:mocked-logo");
  }

  getMerchantData(
    _ctx: IContext,
    _merchant: { name: string; mcc?: string | null },
  ): Promise<{ logoUrl: string | null | undefined }> {
    return Promise.resolve({ logoUrl: "https://plaid-merchant-logos.plaid.com/apple_63.png" });
  }
}
