# @core/semaphore-manager

## Contents

- [Overview](#overview)
- [Usage](#usage)
  - [Importing Semaphore Manager](#importing-semaphore-manager)
  - [Loading Semaphores](#loading-semaphores)
  - [Checking if an Entity is Locked](#checking-if-an-entity-is-locked)
  - [Locking an Entity](#locking-an-entity)
  - [Unlocking an Entity](#unlocking-an-entity)
  - [Automatically Unlocking Entities](#automatically-unlocking-entities)
- [Adding Additional Entity Types](#adding-additional-entity-types)

## Overview

The Semaphore Manager library is used to manage semaphores to control the locking and unlocking of entities.
Using this library, you can lock and unlock one or more entities of the same type at a time.

## Usage

To use the Semaphore Manager, you need to do the following steps:

- Import the required libraries:
  - `import { DynamoDBClient } from '@core/dynamodb';`
  - `import { SemaphoreManager, EntityType } from "@core/semaphore-manager";`
- Set the `dbClient` dependency to `new DynamoDBClient()`
- Instantiate a `SemaphoreManager` object
- Call the `loadSemaphores()` method to get the semaphores for locked entities
- Call the `findSemaphore()` method to check if an entity is locked
- Call the `lock()` or `unlock()` methods to lock or unlock one or more entities

Examples of how to do these steps are in the following sections.

### Importing Semaphore Manager

Before you can use the Semaphore Manager, you must import it into your project. After that, you instantiate the
SemaphoreManager object, passing the entity type and context object:

<pre>
import { SemaphoreManager } from '@core/semaphore-manager';
...
const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
...
</pre>

### Loading Semaphores

When you load semaphores, the library reads semaphore events from the Event Store, and projects them into an array
of semaphores, one for each entity that is locked. The semaphore also includes the ID of the user who locked the
entity.

The `loadSemaphores()` method loads the semaphores from the database, caches them internally, and also returns the
array of semaphores:

<pre>
import { SemaphoreManager } from '@core/semaphore-manager';
...
const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
const semaphores = semaphoreManager.loadSemaphores();
...
</pre>

### Checking if an Entity is Locked

If a semaphore exists for the specified entity type and ID, the entity is considered locked. Use the `lockedByUserId`
property to determine which user locked the entity. If the entity is locked by the current user, then the entity can
be modified. If it's locked by another user, it should not be modified.

<pre>
import { SemaphoreManager } from '@core/semaphore-manager';
...
const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
semaphoreManager.loadSemaphores();
...
const semaphore = semaphoreManager.findSemaphore(entityId);
if (semaphore) {
	// Entity is locked by someone.
	if (semaphore.lockedByUserId !== ctx.user.ID) {
		// Entity is locked by someone else.
		// Handle request as appropriate.
	}
} else {
	// Entity is not locked. Party on!
}
...
</pre>

### Locking an Entity

To lock one or more entities, call the `lock()` method, passing an array of entity IDs.

**NOTE:** A single lock operation can lock a maximum of 500 entity IDs. If you need to lock more than 500 entities,
batch the IDs and make multiple calls to the `lock()` method.

<pre>
import { SemaphoreManager } from '@core/semaphore-manager';
...
const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
semaphoreManager.loadSemaphores();
const semaphore = semaphoreManager.findSemaphore(entityId);
if (semaphore && semaphore.lockedByUserId !== ctx.user.ID) {
	return done(ApiResponse.invalidRequest(`Locked.`);
}
await semaphoreManager.lock([entityId]);
...
</pre>

### Unlocking an Entity

You can unlock one or more entities using the `unlock()` method.

**NOTE:** A single unlock operation can unlock a maximum of 500 entity IDs. If you need to lock more than 500 entities,
batch the IDs and make multiple calls to the `unlock()` method.

<pre>
import { SemaphoreManager } from '@core/semaphore-manager';
...
const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
semaphoreManager.loadSemaphores();
...
await semaphoreManager.unlock([entityId]);
...
</pre>

### Automatically Unlocking Entities

SemaphoreManager automatically unlocks entities by leveraging the time window of the event store. This is achieved by setting
a time-to-live (TTL) for the semaphores, and using the TTL to calculate how far back in the event store to go to
load semaphore events.

The default TTL is two hours, but can range from 1 minute to 120 minutes, and can be set in one of two ways:

1. Pass a TTL value to the `loadSemaphores()` method
2. Set the value of the `CID_SEMAPHORE_TTL` environment variable

**NOTE:** When a value is specified in the `CID_SEMAPHORE_TTL` environment variable, if the value is valid, it takes
precedence over any value passed to the `loadSemaphores()` method.

## Adding Additional Entity Types

If you wish to add support for additional entity types, add a constant to the `EntityType` enum in `Types.ts`.
