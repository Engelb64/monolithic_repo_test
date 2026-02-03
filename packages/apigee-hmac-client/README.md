# Apigee HMAC Client

A TypeScript package for authenticating with Apigee using HMAC signatures and SSL certificates.

## Features

- Complete TypeScript support with full type definitions
- HMAC-based authentication for Apigee APIs
- SSL certificate support for secure connections
- All HTTP methods (GET, POST, PUT, DELETE, PATCH)
- Automatic signature generation
- Promise-based API using axios

## Installation

```bash
npm install apigee-hmac-client
```

## Usage

### Basic Configuration

```typescript
import { ApigeeClient, ApigeeClientConfig } from "apigee-hmac-client";

const config: ApigeeClientConfig = {
  key: "your-api-key",
  secret: "your-api-secret",
  ssl: {
    cert: "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----",
    key: "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----",
    passphrase: "your-passphrase", // Optional
    rejectUnauthorized: true,
  },
};

const client = new ApigeeClient(config);
```

### Making Requests

```typescript
// GET request
const response = await client.get("https://api.example.com/endpoint");

// POST request with data
const data = { name: "Item", description: "Description" };
const response = await client.post("https://api.example.com/endpoint", data);

// PUT request
const response = await client.put("https://api.example.com/endpoint/1", data);

// DELETE request
const response = await client.delete("https://api.example.com/endpoint/1");
```

### Typed Requests

```typescript
interface ApiResponse<T> {
  data: T;
  status: string;
}

// GET with typing
const response = await client.get<ApiResponse<any[]>>("https://api.example.com/items");

// POST with typed data
const response = await client.post<ApiResponse<any>>(
  "https://api.example.com/items",
  { name: "Item" }
);
```

### Custom Headers

```typescript
const response = await client.get("https://api.example.com/endpoint", {
  headers: {
    "X-Custom-Header": "value",
  },
  timeout: 10000,
});
```

## Configuration

### ApigeeClientConfig

| Property | Type      | Required | Description                   |
| -------- | --------- | -------- | ----------------------------- |
| `key`    | string    | Yes      | Apigee API key                |
| `secret` | string    | Yes      | Apigee API secret             |
| `ssl`    | SSLConfig | No       | SSL certificate configuration |

### SSLConfig

| Property             | Type    | Required | Description                                      |
| -------------------- | ------- | -------- | ------------------------------------------------ |
| `cert`               | string  | Yes      | SSL certificate content (PEM format)             |
| `key`                | string  | Yes      | Private key content (PEM format)                 |
| `passphrase`         | string  | No       | Passphrase for private key                       |
| `rejectUnauthorized` | boolean | No       | Reject unauthorized certificates (default: true) |

## SSL Certificate Setup

Provide certificate and key content as strings:

```typescript
const config: ApigeeClientConfig = {
  key: process.env.APIGEE_KEY,
  secret: process.env.APIGEE_SECRET,
  ssl: {
    cert: process.env.SSL_CERT,
    key: process.env.SSL_KEY,
    rejectUnauthorized: process.env.NODE_ENV === "production",
  },
};
```

## HMAC Signature

The package automatically generates HMAC signatures using:

- Timestamp (current time in milliseconds)
- Nonce (36-character random string)
- HTTP method
- Resource URI
- Host and port
- SHA256 HMAC of request body

**Signature format:**

```
MAC id="api-key",ts="timestamp",nonce="nonce", bodyhash="body-hash", mac="mac-hash"
```

## Error Handling

```typescript
try {
  const response = await client.get("https://api.example.com/endpoint");
  console.log(response.data);
} catch (error) {
  console.error("Request failed:", error.message);
}
```

## Service Class Example

```typescript
export class ApiService {
  private client: ApigeeClient;
  private baseUrl: string;

  constructor(config: ApigeeClientConfig, baseUrl: string) {
    this.client = new ApigeeClient(config);
    this.baseUrl = baseUrl;
  }

  async getData(): Promise<any[]> {
    const response = await this.client.get(`${this.baseUrl}/data`);
    return response.data;
  }

  async createItem(item: any): Promise<any> {
    const response = await this.client.post(`${this.baseUrl}/items`, item);
    return response.data;
  }
}
```

## AWS Lambda Example

```typescript
export const handler = async (event: any) => {
  const client = new ApigeeClient({
    key: process.env.APIGEE_KEY,
    secret: process.env.APIGEE_SECRET,
    ssl: {
      cert: process.env.SSL_CERT,
      key: process.env.SSL_KEY,
    },
  });

  try {
    const response = await client.get(`${process.env.API_URL}/endpoint`);
    return {
      statusCode: 200,
      body: JSON.stringify(response.data),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
```

## Requirements

- Node.js 14.0.0 or higher
- Valid Apigee API credentials
- Valid SSL certificates (if using SSL)

## Dependencies

- axios: HTTP client
- crypto-js: HMAC signature generation

## License
