// The types of personal records, with their fields.
const cryptoNetworks = ["Hyperliquid Core", "Hyperliquid EVM", "Bitcoin", "Ethereum", "Solana", "BNB Smart Chain", "Base", "Arbitrum One", "OP Mainnet", "Polygon", "Avalanche C-Chain", "TRON", "XRP Ledger", "Cardano", "Dogecoin", "Litecoin", "Sui", "Aptos", "TON", "Stellar"];
const cryptoAssets = ["USDC", "BTC", "ETH", "USDT", "HYPE", "BNB", "SOL", "XRP", "ADA", "DOGE", "TRX", "LINK", "AVAX", "SUI", "XLM", "LTC", "TON", "DOT", "BCH", "DAI"];
const piiOntology = {
  Secret: { apiType: "Secret", name: "Secrets", category: "Secrets", privateOnly: true, personPolicy: "single", fields: { secretType: { type: "text", label: "Type" }, application: { type: "text", label: "Application" }, approvalLevel: { type: "number", label: "Approval level" } } },
  SSHKey: { apiType: "SSHKey", category: "SSH keys", fields: { publicValue: { label: "Public value", type: "text" }, fingerprint: "text", origin: "text", status: "text", requiredLoA: "number" } },
  Person: { apiType: "Person", category: "People", fields: { fullName: "text", email: "text", homePhone: { label: "Home phone", type: "text" }, officePhone: { label: "Office phone", type: "text" }, cellPhone: { label: "Cell phone", type: "text" }, birthDate: "date", birthPlace: "text" } },
  Email: { apiType: "Email", category: "Contact Information", fields: { email: "text" } },
  Phone: { apiType: "Phone", category: "Contact Information", fields: { phoneNumber: "text" } },
  Business: { apiType: "Business", category: "Organizations", fields: { legalName: "text", registrationNumber: "text", website: "text" } },
  Car: { apiType: "Car", category: "Cars", fields: { make: "text", model: "text", year: "number", vin: "text", licensePlate: "text" } },
  Medication: { apiType: "Medication", category: "Health", fields: { medicationName: "text", strength: "text", dose: "text", route: "text", frequency: "text", reason: "text", prescriber: "text", startDate: "date", endDate: "date", notes: "text" } },
  Allergy: { apiType: "Allergy", category: "Health", fields: { substance: "text", reaction: "text", notes: "text" } },
  MembershipCard: { apiType: "MembershipCard", category: "Membership Cards", fields: { memberName: "text", organizationName: "text", memberNumber: "text", membershipType: "text", issueDate: "date", expirationDate: "date", notes: "text" } },
  MedicareCard: { apiType: "MedicareCard", category: "Insurance", fields: { memberName: { label: "Name", type: "text" }, medicareNumber: { label: "Medicare Number", type: "text", sensitive: true }, partAStartDate: { label: "Part A Coverage Start Date", type: "date" }, partBStartDate: { label: "Part B Coverage Start Date", type: "date" }, notes: "text" } },
  BlueCrossCard: { apiType: "BlueCrossCard", category: "Insurance", fields: { memberName: { label: "Member Name", type: "text" }, planIssuer: { label: "Plan Issuer", type: "text" }, memberId: { label: "Member ID", type: "text", sensitive: true }, groupNumber: { label: "Group Number", type: "text" }, planName: { label: "Plan Name", type: "text" }, rxBin: { label: "RxBIN", type: "text" }, rxPcn: { label: "RxPCN", type: "text" }, rxGroup: { label: "Rx Group", type: "text" }, memberServicesPhone: { label: "Member Services Phone", type: "text" }, notes: "text" } },
  Insurance: { apiType: "Insurance", category: "Insurance", fields: { provider: "text", memberNumber: "text", groupNumber: "text" } },
  InsurancePolicy: { apiType: "InsurancePolicy", category: "Insurance", fields: { policyKind: { label: "Kind of insurance", type: "choice", choices: ["Home", "Renters", "Car", "Life", "Travel", "Pet", "Liability"], allowOther: true }, company: "text", policyNumber: { label: "Policy number", type: "text", sensitive: true }, insured: { label: "Who or what is insured", type: "text" }, claimsPhone: { label: "Phone for claims", type: "text" }, startDate: { label: "Policy start date", type: "date" }, endDate: { label: "Policy end date", type: "date" }, notes: "text" } },
  Address: { apiType: "Address", category: "Addresses", fields: { street: "text", city: "text", region: "text", postalCode: "text", country: "text" } },
  CreditCard: { apiType: "CreditCard", category: "Credit Cards", fields: { cardType: { label: "Card Type", type: "choice", choices: ["American Express", "Visa", "Mastercard", "Discover", "Other"] }, cardholder: "text", cardNumber: "text", expiration: "month", securityCode: "text", issuingBank: "text" } },
  CryptoAddress: { apiType: "CryptoAddress", category: "Crypto Addresses", fields: { network: { label: "Network", type: "choice", choices: cryptoNetworks, allowOther: true }, asset: { label: "Asset", type: "choice", choices: cryptoAssets, allowOther: true }, address: "text", memoOrTag: "text", notes: "text" } },
  BankAccount: { apiType: "BankAccount", category: "Bank Accounts", fields: { bank: "text", accountHolder: "text", accountNumber: "text", routingNumber: "text", iban: "text" } },
  DriversLicense: { apiType: "DriversLicense", category: "Identity Documents", fields: { holderName: "text", licenseNumber: "text", issuingRegion: "text", expirationDate: "date" } },
  Passport: { apiType: "Passport", category: "Identity Documents", fields: { holderName: "text", passportNumber: "text", issuingCountry: "text", expirationDate: "date", nationality: "text", birthDateMrz: { label: "Birth date (YYMMDD from chip)", type: "text" }, expirationDateMrz: { label: "Expiry date (YYMMDD from chip)", type: "text" }, gender: "text", mrz: "text" } },
  Custom: { apiType: "Custom", category: "Other", fields: { description: "text" } }
};
for (const definition of Object.values(piiOntology)) {
  definition.categoryId = definition.category === "Identity Documents" ? "category:Government Certificates" : "category:" + definition.category;
  if (definition.category !== "People") definition.fields.associatedWith = { label: "Associated person or organization", type: "reference" };
}
for (const type of ["Passport", "MedicareCard", "BlueCrossCard"]) piiOntology[type].fields.associatedWith = { label: "Associated Person", type: "reference" };
export {
  piiOntology
};
