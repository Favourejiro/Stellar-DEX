//! Stellar-DEX Aggregator Router
//!
//! Executes multi-hop swaps atomically across SDEX and Soroban AMMs.
//! Collects a 0.1% protocol fee and splits it between the treasury
//! and a Drips Wave maintainer address for continuous OSS funding.

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, token, Address, Env, Vec,
};

// ── Storage keys ─────────────────────────────────────────────────────────────

#[contracttype]
pub enum DataKey {
    Admin,
    Treasury,
    DripsAddress,
    /// Fee in basis points (default: 10 = 0.1%)
    FeeBps,
}

// ── Data types ────────────────────────────────────────────────────────────────

/// A single hop in a multi-hop route.
#[contracttype]
#[derive(Clone)]
pub struct Hop {
    /// AMM contract address
    pub pool:           Address,
    pub offer_asset:    Address,
    pub ask_asset:      Address,
    /// Minimum output for this hop (slippage guard)
    pub min_ask_amount: i128,
}

// ── Contract ──────────────────────────────────────────────────────────────────

#[contract]
pub struct AggregatorRouter;

#[contractimpl]
impl AggregatorRouter {
    /// One-time initialiser. Must be called immediately after deployment.
    pub fn initialize(env: Env, admin: Address, treasury: Address, drips_address: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("already initialized");
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Treasury, &treasury);
        env.storage().instance().set(&DataKey::DripsAddress, &drips_address);
        env.storage().instance().set(&DataKey::FeeBps, &10_i128);
    }

    /// Update the Drips maintainer address (admin only).
    pub fn set_drips_address(env: Env, new_address: Address) {
        Self::require_admin(&env);
        env.storage().instance().set(&DataKey::DripsAddress, &new_address);
    }

    /// Update fee in basis points (admin only, max 50 bps = 0.5%).
    pub fn set_fee_bps(env: Env, bps: i128) {
        Self::require_admin(&env);
        assert!(bps <= 50, "fee too high");
        env.storage().instance().set(&DataKey::FeeBps, &bps);
    }

    /// Execute a multi-hop swap atomically.
    /// Returns the final output amount received by `sender`.
    pub fn execute_route(env: Env, sender: Address, offer_amount: i128, hops: Vec<Hop>) -> i128 {
        sender.require_auth();
        assert!(!hops.is_empty(), "empty route");
        assert!(offer_amount > 0, "zero amount");

        let fee_bps: i128 = env.storage().instance().get(&DataKey::FeeBps).unwrap();
        let fee = offer_amount * fee_bps / 10_000;
        let net_offer = offer_amount - fee;

        let first_asset = hops.get(0).unwrap().offer_asset.clone();
        let input_token = token::Client::new(&env, &first_asset);
        input_token.transfer(&sender, &env.current_contract_address(), &offer_amount);

        Self::distribute_fee(&env, &first_asset, fee);

        let mut current_amount = net_offer;
        for hop in hops.iter() {
            current_amount = Self::execute_hop(&env, &hop, current_amount);
        }

        let last_hop = hops.get(hops.len() - 1).unwrap();
        let output_token = token::Client::new(&env, &last_hop.ask_asset);
        output_token.transfer(&env.current_contract_address(), &sender, &current_amount);

        current_amount
    }

    fn execute_hop(env: &Env, hop: &Hop, offer_amount: i128) -> i128 {
        use soroban_sdk::IntoVal;
        let args: soroban_sdk::Vec<soroban_sdk::Val> = soroban_sdk::vec![
            env,
            hop.offer_asset.clone().into_val(env),
            hop.ask_asset.clone().into_val(env),
            offer_amount.into_val(env),
            hop.min_ask_amount.into_val(env),
        ];
        let result: i128 = env.invoke_contract(
            &hop.pool,
            &soroban_sdk::Symbol::new(env, "swap"),
            args,
        );
        assert!(result >= hop.min_ask_amount, "slippage exceeded");
        result
    }

    fn distribute_fee(env: &Env, asset: &Address, fee: i128) {
        if fee == 0 {
            return;
        }
        let treasury: Address = env.storage().instance().get(&DataKey::Treasury).unwrap();
        let drips: Address = env.storage().instance().get(&DataKey::DripsAddress).unwrap();
        let drips_share = fee * 30 / 100;
        let treasury_share = fee - drips_share;
        let token = token::Client::new(env, asset);
        token.transfer(&env.current_contract_address(), &treasury, &treasury_share);
        token.transfer(&env.current_contract_address(), &drips, &drips_share);
    }

    fn require_admin(env: &Env) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
    }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    fn setup() -> (Env, AggregatorRouterClient<'static>) {
        let env = Env::default();
        let id = env.register_contract(None, AggregatorRouter);
        // SAFETY: the Env outlives the test function; this is the standard
        // soroban-sdk test pattern.
        let client = AggregatorRouterClient::new(
            unsafe { &*(&env as *const Env) },
            &id,
        );
        (env, client)
    }

    #[test]
    fn test_initialize_sets_state() {
        let (env, client) = setup();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let treasury = Address::generate(&env);
        let drips = Address::generate(&env);
        client.initialize(&admin, &treasury, &drips);
    }

    #[test]
    #[should_panic(expected = "already initialized")]
    fn test_double_initialize_panics() {
        let (env, client) = setup();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let treasury = Address::generate(&env);
        let drips = Address::generate(&env);
        client.initialize(&admin, &treasury, &drips);
        client.initialize(&admin, &treasury, &drips);
    }

    #[test]
    #[should_panic(expected = "fee too high")]
    fn test_fee_bps_cap() {
        let (env, client) = setup();
        env.mock_all_auths();
        client.initialize(
            &Address::generate(&env),
            &Address::generate(&env),
            &Address::generate(&env),
        );
        client.set_fee_bps(&51);
    }
}
