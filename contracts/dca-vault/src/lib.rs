//! Stellar-DEX DCA Vault
//!
//! Users deposit a base asset and configure time-weighted swap parameters.
//! A permissionless keeper network calls `trigger_swap` at the configured
//! interval; the keeper earns a small tip for each successful execution.

#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

// ── Storage keys ─────────────────────────────────────────────────────────────

#[contracttype]
pub enum DataKey {
    /// DcaConfig keyed by user address
    Config(Address),
    /// AggregatorRouter contract address
    Router,
}

// ── Data types ────────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone)]
pub struct DcaConfig {
    pub base_asset:          Address,
    pub target_asset:        Address,
    pub amount_per_interval: i128,
    pub interval_seconds:    u64,
    pub last_swap_timestamp: u64,
    /// Small XLM tip paid to the keeper per execution
    pub keeper_tip:          i128,
    /// Total remaining balance available for DCA swaps
    pub balance:             i128,
}

// ── Contract ──────────────────────────────────────────────────────────────────

#[contract]
pub struct DcaVault;

#[contractimpl]
impl DcaVault {
    /// Set the aggregator router address (one-time, immutable after first set).
    pub fn initialize(env: Env, router: Address) {
        if env.storage().instance().has(&DataKey::Router) {
            panic!("already initialized");
        }
        env.storage().instance().set(&DataKey::Router, &router);
    }

    /// Deposit base asset and configure DCA parameters.
    ///
    /// Calling again overwrites the existing config (user can top-up or reconfigure).
    pub fn deposit(
        env: Env,
        user: Address,
        base_asset: Address,
        target_asset: Address,
        deposit_amount: i128,
        amount_per_interval: i128,
        interval_seconds: u64,
        keeper_tip: i128,
    ) {
        user.require_auth();
        assert!(deposit_amount > 0, "zero deposit");
        assert!(amount_per_interval > 0 && amount_per_interval <= deposit_amount, "bad interval amount");
        assert!(interval_seconds >= 60, "interval too short");

        // Pull deposit into vault.
        let token = token::Client::new(&env, &base_asset);
        token.transfer(&user, &env.current_contract_address(), &deposit_amount);

        // Merge with existing balance if reconfiguring.
        let existing_balance = env
            .storage()
            .persistent()
            .get::<_, DcaConfig>(&DataKey::Config(user.clone()))
            .map(|c: DcaConfig| c.balance)
            .unwrap_or(0);

        let config = DcaConfig {
            base_asset,
            target_asset,
            amount_per_interval,
            interval_seconds,
            last_swap_timestamp: env.ledger().timestamp(),
            keeper_tip,
            balance: existing_balance + deposit_amount,
        };
        env.storage().persistent().set(&DataKey::Config(user), &config);
    }

    /// Called by the keeper network to execute one DCA interval for `user`.
    ///
    /// Permissionless: anyone can call, but timing is validated on-chain.
    /// The caller receives `keeper_tip` from the vault balance as incentive.
    pub fn trigger_swap(env: Env, keeper: Address, user: Address) {
        let mut config: DcaConfig = env
            .storage()
            .persistent()
            .get(&DataKey::Config(user.clone()))
            .expect("no config");

        let now = env.ledger().timestamp();
        assert!(
            now >= config.last_swap_timestamp + config.interval_seconds,
            "too early"
        );
        assert!(config.balance >= config.amount_per_interval + config.keeper_tip, "insufficient balance");

        // Deduct this interval's swap amount + keeper tip.
        config.balance -= config.amount_per_interval + config.keeper_tip;
        config.last_swap_timestamp = now;

        // Pay keeper tip.
        let base_token = token::Client::new(&env, &config.base_asset);
        base_token.transfer(&env.current_contract_address(), &keeper, &config.keeper_tip);

        // Approve router to pull swap amount, then invoke execute_route.
        let router: Address = env.storage().instance().get(&DataKey::Router).unwrap();
        base_token.approve(
            &env.current_contract_address(),
            &router,
            &config.amount_per_interval,
            &(env.ledger().sequence() + 1),
        );

        // Single-hop route: base → target via best available pool.
        {
            use soroban_sdk::IntoVal;
            let args: soroban_sdk::Vec<soroban_sdk::Val> = soroban_sdk::vec![
                &env,
                env.current_contract_address().into_val(&env),
                config.amount_per_interval.into_val(&env),
                soroban_sdk::Vec::<soroban_sdk::Val>::new(&env).into_val(&env),
            ];
            env.invoke_contract::<i128>(
                &router,
                &soroban_sdk::Symbol::new(&env, "execute_route"),
                args,
            );
        }

        // Persist updated config.
        env.storage().persistent().set(&DataKey::Config(user), &config);
    }

    /// Withdraw remaining balance and cancel DCA.
    pub fn withdraw(env: Env, user: Address) {
        user.require_auth();
        let config: DcaConfig = env
            .storage()
            .persistent()
            .get(&DataKey::Config(user.clone()))
            .expect("no config");

        if config.balance > 0 {
            let token = token::Client::new(&env, &config.base_asset);
            token.transfer(&env.current_contract_address(), &user, &config.balance);
        }
        env.storage().persistent().remove(&DataKey::Config(user));
    }

    /// Read a user's current DCA config.
    pub fn get_config(env: Env, user: Address) -> Option<DcaConfig> {
        env.storage().persistent().get(&DataKey::Config(user))
    }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    #[test]
    fn test_initialize_once() {
        let env = Env::default();
        let id = env.register_contract(None, DcaVault);
        let client = DcaVaultClient::new(&env, &id);
        let router = Address::generate(&env);
        client.initialize(&router);
    }

    #[test]
    #[should_panic(expected = "already initialized")]
    fn test_double_initialize_panics() {
        let env = Env::default();
        let id = env.register_contract(None, DcaVault);
        let client = DcaVaultClient::new(&env, &id);
        let router = Address::generate(&env);
        client.initialize(&router);
        client.initialize(&router);
    }
}
